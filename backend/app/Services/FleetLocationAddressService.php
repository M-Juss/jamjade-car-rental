<?php

namespace App\Services;

use App\Enums\BookingStatus;
use App\Models\Booking;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

class FleetLocationAddressService
{
    public const LOOKUP_INTERVAL_SECONDS = 60;

    public function __construct(private readonly FleetTrackerService $fleet) {}

    public function forBooking(Booking $booking): array
    {
        $cacheKey = 'fleet-address:'.$booking->id;
        $point = $this->fleet->latestLocation($booking);
        if ($booking->status !== BookingStatus::Ongoing || $point === null) {
            Cache::forget($cacheKey);

            return $this->result(null);
        }
        $signature = $this->signature($point);
        $cached = $this->cached($cacheKey);
        if (($cached['signature'] ?? null) === $signature) {
            return $this->result($point, $booking, $cached['address'], $cached['attribution']);
        }
        Cache::forget($cacheKey);
        $attemptKey = 'fleet-address-attempt:'.$booking->id;
        $lastAttempt = (int) Cache::get($attemptKey, 0);
        $retryAfter = max(0, self::LOOKUP_INTERVAL_SECONDS - (now()->timestamp - $lastAttempt));
        if ($retryAfter > 0) {
            return $this->result($point, retryAfter: $retryAfter);
        }
        $key = config('services.geoapify.key');
        abort_unless(filled($key), 503, 'Address lookup is unavailable.');
        if (! Cache::add($attemptKey, now()->timestamp, self::LOOKUP_INTERVAL_SECONDS)) {
            return $this->result($point, retryAfter: self::LOOKUP_INTERVAL_SECONDS);
        }
        try {
            $response = Http::acceptJson()->withoutRedirecting()->connectTimeout(3)->timeout(6)->get('https://api.geoapify.com/v1/geocode/reverse', [
                'lat' => $point['latitude'], 'lon' => $point['longitude'],
                'format' => 'json', 'limit' => 1, 'lang' => 'en', 'apiKey' => $key,
            ]);
            $data = $response->successful() ? $response->json('results.0') : null;
        } catch (\Throwable) {
            // Provider exceptions may contain the key and coordinates; never report them.
            abort(503, 'Address lookup is unavailable.');
        }
        abort_unless($response->successful(), 503, 'Address lookup is unavailable.');

        $booking->refresh();
        $current = $this->fleet->latestLocation($booking);
        if ($booking->status !== BookingStatus::Ongoing || $current === null) {
            return $this->result(null);
        }
        if ($this->signature($current) !== $signature) {
            return $this->result($current, retryAfter: self::LOOKUP_INTERVAL_SECONDS);
        }
        $address = is_string($data['formatted'] ?? null) ? trim($data['formatted']) : '';
        if ($address === '' || mb_strlen($address) > 1000) {
            return $this->result($current, retryAfter: self::LOOKUP_INTERVAL_SECONDS);
        }
        $attribution = [['text' => 'Powered by Geoapify', 'url' => 'https://www.geoapify.com/']];
        $source = $data['datasource'] ?? [];
        $sourceText = is_string($source['attribution'] ?? null) ? trim(strip_tags($source['attribution'])) : '';
        $sourceUrl = $source['url'] ?? null;
        if ($sourceText !== '' && mb_strlen($sourceText) <= 300 && is_string($sourceUrl)
            && strlen($sourceUrl) <= 1000 && filter_var($sourceUrl, FILTER_VALIDATE_URL)
            && parse_url($sourceUrl, PHP_URL_SCHEME) === 'https') {
            $attribution[] = ['text' => $sourceText, 'url' => $sourceUrl];
        }
        Cache::put($cacheKey, Crypt::encryptString(json_encode([
            'signature' => $signature, 'address' => $address, 'attribution' => $attribution,
        ], JSON_THROW_ON_ERROR)), CarbonImmutable::parse($current['expiresAt']));

        return $this->result($current, $booking, $address, $attribution);
    }

    private function cached(string $key): ?array
    {
        $value = Cache::get($key);
        if (! is_string($value)) {
            return null;
        }
        try {
            return json_decode(Crypt::decryptString($value), true, flags: JSON_THROW_ON_ERROR);
        } catch (DecryptException|\JsonException) {
            Cache::forget($key);

            return null;
        }
    }

    private function signature(array $point): string
    {
        return hash_hmac('sha256', json_encode([$point['latitude'], $point['longitude']], JSON_THROW_ON_ERROR), config('app.key'));
    }

    private function result(?array $point, ?Booking $booking = null, ?string $address = null, array $attribution = [], int $retryAfter = 0): array
    {
        return [
            'address' => $address, 'location' => $point,
            'locationAt' => $address === null ? null : $booking?->telematicsTrip?->last_location_at?->toISOString(),
            'attribution' => $attribution, 'retryAfterSeconds' => $retryAfter,
        ];
    }
}
