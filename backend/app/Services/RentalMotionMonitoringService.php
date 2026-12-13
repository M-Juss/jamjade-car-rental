<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\DriveMonitoringSession;
use App\Models\TelematicsTrip;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class RentalMotionMonitoringService
{
    public function __construct(private readonly LocationMonitoringService $locations) {}

    public function enabled(): bool
    {
        return app(TelematicsCalibrationProfileService::class)->active()['id'] === 'rc_demo';
    }

    public function start(User $user, string $code, array $input): DriveMonitoringSession
    {
        return DB::transaction(function () use ($user, $code, $input) {
            User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $booking = $this->booking($user, $code);
            abort_unless($this->enabled() && $this->locations->canMonitor($booking), 422, 'Motion monitoring is unavailable for this rental.');
            $trip = $booking->telematicsTrip;
            if (! $trip) {
                $trip = $booking->telematicsTrips()->create([
                    'operator_user_id' => $user->id, 'status' => 'started', 'started_at' => now(),
                ]);
            }
            abort_unless($trip->operator_user_id === $user->id, 403);
            $trip = TelematicsTrip::whereKey($trip->id)->lockForUpdate()->firstOrFail();
            $previous = DriveMonitoringSession::where('user_id', $user->id)->where('client_session_id', $input['client_session_id'])->first();
            if ($previous) {
                abort_unless((int) $previous->telematics_trip_id === $trip->id, 409, 'Monitoring details changed.');
                abort_unless($previous->consent_version === $input['consent_version'], 409, 'Review motion monitoring consent again.');

                return $previous;
            }
            abort_if(DriveMonitoringSession::where('user_id', $user->id)->where('status', 'active')->exists(), 409, 'Finish the previous motion transfer before starting again.');
            $modelHash = app(RcVehicleModelService::class)->modelHash($booking, ($input['model_contract_version'] ?? null) === 'rc-model-registry-v1');
            $reference = app(RentalMotionReferenceService::class)->reference($booking->telematicsSetupSession);
            $expectedConsent = ($reference['sensor_source'] ?? null) === TelematicsCalibrationService::IOS_SOURCE
                ? 'rental-rc-motion-ios-v1' : 'rental-rc-motion-v1';
            abort_unless($input['consent_version'] === $expectedConsent, 422, 'Review motion monitoring consent on the calibrated phone.');
            if ($trip->status === 'paused') {
                $trip->update(['status' => 'started', 'resumed_at' => now()]);
            }

            return DriveMonitoringSession::create(['telematics_trip_id' => $trip->id, 'user_id' => $user->id,
                'client_session_id' => $input['client_session_id'], 'reference_run_id' => null,
                'coverage_version' => 1,
                'sensor_platform' => 'rc', 'consent_version' => $expectedConsent, 'status' => 'active', 'runtime_reference' => $reference,
                'capture_started_ms' => now()->getTimestampMs(), 'model_sha256' => $modelHash, 'consented_at' => now()]);
        });
    }

    public function batch(User $user, string $code, string $id, array $input): array
    {
        return DB::transaction(function () use ($user, $code, $id, $input) {
            $booking = $this->booking($user, $code);
            $session = $this->session($booking, $user, $id);
            abort_unless($this->enabled(), 403);
            // Closed captures and ended rentals can drain only earlier windows.
            $cutoff = $session->capture_closed_ms;
            if (! $this->locations->canMonitor($booking)) {
                $cutoff ??= ($booking->returnRecord?->vehicle_received_at ?? $booking->telematicsTrip->ended_at ?? now())->getTimestampMs();
                $session->update(['capture_closed_ms' => $cutoff]);
            }
            $limit = min(28800000, max(0, ($cutoff ?? now()->getTimestampMs()) - $session->capture_started_ms));
            abort_unless(max(array_column($input['windows'], 'end_ms')) <= $limit, 409, 'These readings extend beyond the monitoring period.');
            $result = app(DriveMonitoringBatchService::class)->receive(
                $session, $input, app(RentalDrivingReportService::class)->acceptsLateReadings($booking)
            );
            app(FleetMonitoringPublisher::class)->changed();

            return $result;
        });
    }

    public function stop(User $user, string $code, string $id, bool $interrupted = false): DriveMonitoringSession
    {
        return DB::transaction(function () use ($user, $code, $id, $interrupted) {
            $session = $this->session($this->booking($user, $code), $user, $id);
            if ($session->status !== 'stopped') {
                app(DriveMonitoringEventService::class)->finish($session);
                $session->update(['status' => 'stopped', 'ended_at' => now(),
                    'sync_interrupted' => $interrupted, 'capture_closed_ms' => $session->capture_closed_ms ?? now()->getTimestampMs()]);
                $trip = TelematicsTrip::whereKey($session->telematics_trip_id)->lockForUpdate()->firstOrFail();
                if ($trip->status === 'started' && ! $trip->location_session_hash) {
                    $trip->update(['status' => 'paused', 'paused_at' => now()]);
                }
                app(FleetMonitoringPublisher::class)->changed();
            }

            return $session;
        });
    }

    public function state(User $user, string $code): array
    {
        $booking = $this->locations->bookingFor($user, $code);
        $active = $booking->telematicsTrip ? DriveMonitoringSession::where('telematics_trip_id', $booking->telematicsTrip->id)->where('user_id', $user->id)->where('status', 'active')->first() : null;

        return ['available' => $this->enabled() && $this->locations->canMonitor($booking),
            'sensor_platform' => 'rc', 'active_session_id' => $active?->id,
            'report_sync_closed' => ! app(RentalDrivingReportService::class)->acceptsLateReadings($booking)];
    }

    public function details(User $user, string $code, string $id): DriveMonitoringSession
    {
        return DB::transaction(fn () => $this->session($this->booking($user, $code), $user, $id));
    }

    private function booking(User $user, string $code): Booking
    {
        $booking = $this->locations->bookingFor($user, $code);
        Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

        $booking = $booking->fresh(['telematicsTrip', 'telematicsSetupSession', 'returnRecord', 'assignment', 'assignedDriver']);
        abort_unless(app(TelematicsOperatorService::class)->isOperator($booking, $user), 403);

        return $booking;
    }

    private function session(Booking $booking, User $user, string $id): DriveMonitoringSession
    {
        return DriveMonitoringSession::where('telematics_trip_id', $booking->telematicsTrip?->id ?? 0)
            ->where('user_id', $user->id)->lockForUpdate()->findOrFail($id);
    }
}
