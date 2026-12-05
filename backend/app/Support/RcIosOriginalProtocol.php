<?php

namespace App\Support;

use Illuminate\Support\Facades\Validator;

/** Core Motion originals retain their native units and independent receipt clock. */
class RcIosOriginalProtocol
{
    public const CHANNELS = ['accelerometer' => 'g', 'gyroscope' => 'rad/s', 'device_motion' => 'core_motion_composite'];

    public static function manifest(array $m): array
    {
        Validator::make($m, [
            'protocol_version' => 'required|integer|in:3', 'source' => 'required|in:ios_core_motion_v3',
            'coordinate_frame' => 'required|in:core_motion_device', 'recording_id' => 'required|uuid',
            'collection_session_id' => 'required|uuid', 'state' => 'required|in:stopped,interrupted',
            'integrity' => 'required|in:sealed,verified_prefix', 'consent_version' => 'required|integer|in:3',
            'context.consent' => 'required|accepted', 'context.gps_consent' => 'required|accepted',
            'context.name' => 'required|string|max:200', 'context.surface' => 'required|string|max:100',
            'context.recording_kind' => 'required|in:maneuver_trial,stationary_reference,forward_reference',
            'context.mount_method' => 'required|string|max:100', 'context.slope' => 'required|in:level,uphill,downhill',
            'started_at_utc' => 'required|date', 'duration_ms' => 'required|numeric|min:0|max:600000',
            'collection_started_elapsed_ns' => 'required|string',
            'sensor_origin_s' => 'required|numeric|min:0|max:1000000000',
            'channels' => 'required|array:accelerometer,gyroscope,device_motion',
            'chunks' => 'present|array|max:4000', 'chunk_inventory_sha256' => 'required|regex:/^[a-f0-9]{64}$/D',
        ])->validate();
        if ((! is_int($m['sensor_origin_s']) && ! is_float($m['sensor_origin_s'])) || ! is_finite((float) $m['sensor_origin_s'])) {
            RcNativeProtocol::invalid();
        }
        RcNativeProtocol::ns($m['collection_started_elapsed_ns']);
        if ($m['started_elapsed_ns'] !== '0' || abs(RcNativeProtocol::ns($m['ended_elapsed_ns']) / 1e6 - $m['duration_ms']) > 1
            || ! hash_equals($m['chunk_inventory_sha256'], hash('sha256', RcNativeProtocol::canonical($m['chunks'])))) {
            RcNativeProtocol::invalid();
        }
        foreach (self::CHANNELS as $channel => $unit) {
            if (($m['channels'][$channel]['unit'] ?? null) !== $unit) {
                RcNativeProtocol::invalid();
            }
        }
        if (isset($m['collection_binding'])) {
            $binding = $m['collection_binding'];
            Validator::make($binding, [
                'contract_version' => 'required|in:rc-collection-v1', 'research_session_id' => 'required|uuid',
                'mount_version_id' => 'required|uuid', 'preflight_id' => 'required|uuid', 'clock_context_id' => 'required|uuid',
                'catalog_version' => 'required|in:'.implode(',', RcNativeProtocol::EXERCISE_CATALOGS),
                'protocol_code' => 'required|in:'.implode(',', RcNativeProtocol::EXERCISE_CODES),
                'protocol_sha256' => 'required|regex:/^[a-f0-9]{64}$/D',
            ])->validate();
            if (count($binding) !== 8 || ! RcNativeProtocol::exerciseSupported($binding['protocol_code'], $binding['catalog_version'])) {
                RcNativeProtocol::invalid();
            }
        }
        $indices = [];
        $bytes = 0;
        foreach ($m['chunks'] as $chunk) {
            Validator::make($chunk, [
                'channel' => 'required|in:accelerometer,gyroscope,device_motion,events',
                'chunk_index' => 'required|integer|min:0|max:9999', 'sealed' => 'required|accepted',
                'event_count' => 'required|integer|min:1|max:10000',
                'logical_bytes' => 'required|integer|min:1|max:1048576', 'sha256' => 'required|regex:/^[a-f0-9]{64}$/D',
            ])->validate();
            if ($chunk['sealed'] !== true || $chunk['chunk_index'] !== ($indices[$chunk['channel']] ?? 0)) {
                RcNativeProtocol::invalid();
            }
            $indices[$chunk['channel']] = $chunk['chunk_index'] + 1;
            $bytes += $chunk['logical_bytes'];
        }
        if ($bytes > RcNativeProtocol::MAX_RECORDING_BYTES) {
            RcNativeProtocol::invalid();
        }

        return $m;
    }

    public static function events(string $payload, string $channel, array $manifest): array
    {
        if (! in_array($channel, [...array_keys(self::CHANNELS), 'events'], true) || ! str_ends_with($payload, "\n")
            || strlen($payload) > RcNativeProtocol::MAX_CHUNK_BYTES) {
            RcNativeProtocol::invalid('payload');
        }
        $events = [];
        try {
            foreach (explode("\n", substr($payload, 0, -1)) as $line) {
                if (strlen($line) > 4096 || count($events) >= 10000) {
                    RcNativeProtocol::invalid('payload');
                }
                $row = json_decode($line, true, 8, JSON_THROW_ON_ERROR);
                if ($channel === 'events') {
                    Validator::make($row, ['kind' => 'required|string|max:64', 'elapsed_ns' => 'required|string'])->validate();
                    if (RcNativeProtocol::ns($row['elapsed_ns']) > RcNativeProtocol::ns($manifest['ended_elapsed_ns'])) {
                        RcNativeProtocol::invalid('payload');
                    }
                    $events[] = $row;

                    continue;
                }
                Validator::make($row, [
                    'sequence' => 'required|integer|min:0', 'sensor_timestamp_s' => 'required|numeric|min:0|max:1000000000',
                    'received_elapsed_ns' => 'required|string', 'values' => 'required|array|size:'.($channel === 'device_motion' ? 13 : 3),
                    'values.*' => 'required|numeric|between:-1000000000,1000000000', 'background' => 'required|boolean',
                    'segment' => 'required|integer|min:0', 'flags' => 'present|array|max:4',
                    'flags.*' => 'required|in:receipt_gap,source_gap,duplicate_timestamp,backward_timestamp',
                ])->validate();
                if ((! is_int($row['sensor_timestamp_s']) && ! is_float($row['sensor_timestamp_s']))
                    || count(array_filter($row['values'], fn ($value) => (is_int($value) || is_float($value)) && is_finite((float) $value))) !== count($row['values'])
                    || count($row) !== 7 || ! array_is_list($row['values']) || ! is_bool($row['background'])
                    || ! is_int($row['sequence']) || ! is_int($row['segment'])
                    || RcNativeProtocol::ns($row['received_elapsed_ns']) > RcNativeProtocol::ns($manifest['ended_elapsed_ns'])
                    || ($events && ($row['sequence'] <= $events[array_key_last($events)]['sequence']
                        || RcNativeProtocol::ns($row['received_elapsed_ns']) < RcNativeProtocol::ns($events[array_key_last($events)]['received_elapsed_ns'])))) {
                    RcNativeProtocol::invalid('payload');
                }
                // This is a derived source-relative inspection coordinate, never a subtraction
                // of Core Motion boot time and the independent continuous receipt clock.
                $offset = (float) $row['sensor_timestamp_s'] - $manifest['sensor_origin_s'];
                if (! is_finite($offset) || $offset < 0 || $offset > 604800) {
                    RcNativeProtocol::invalid('payload');
                }
                $events[] = [...$row, 'sensor_timestamp_ns' => (string) (int) round($offset * 1e9)];
            }

        } catch (\Throwable) {
            RcNativeProtocol::invalid('payload');
        }

        return $events;
    }
}
