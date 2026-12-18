export type NativeChannel =
  | "accelerometer"
  | "gyroscope"
  | "gravity"
  | "linear_acceleration"
  | "rotation_vector";
export type NativeEvent = {
  sequence: number;
  sensor_timestamp_ns: string;
  received_elapsed_ns: string;
  accuracy?: number;
  sensor_timestamp_s?: number;
  segment?: number;
  flags?: string[];
  values: number[];
  elapsed_ms: number;
};
export type NativeStatistics = {
  event_count: number;
  rate_hz: number | null;
  max_gap_ms: number | null;
  startup_gap_ms: number | null;
  trailing_gap_ms: number | null;
  duplicate_timestamps: number;
  backwards_timestamps: number;
  sequence_gaps: number;
  out_of_interval: number;
  mean_xyz: number[] | null;
  std_xyz: number[] | null;
  rms_magnitude: number | null;
  peak_magnitude: number | null;
};
export type NativeRecording = {
  id: string;
  client_recording_id: string;
  name: string;
  display_code?: string | null;
  surface: string;
  presentation?: {
    recording_number: number | null;
    group_name: string | null;
    slope: "level" | "uphill" | "downhill" | null;
  };
  state: "incomplete" | "verified";
  capture_state: "stopped" | "interrupted";
  duration_ms: number;
  started_at: string;
  verified_at: string | null;
  manifest_sha256: string;
  expected_chunks: number;
  received_chunks: number;
  summary: Partial<Record<NativeChannel, NativeStatistics>> | null;
  annotation_state: "unlabeled" | "reviewed" | "uncertain";
  protocol_version: 2 | 3;
  source: "android_sensor_manager_v2" | "ios_core_motion_v3";
};
export type NativeReview = {
  collection: {
    display_code: string;
    session_number: number;
    mount_number: number;
    protocol_code: string;
    original_protocol_code: string;
    expected_stop_method: string;
    preflight_result: string;
  } | null;
  observation: {
    revision: number;
    completed_as_planned: boolean | null;
    source: string;
    observer_code: string | null;
    flags: string[];
    actual_stop_method: string;
    initial_deviation?: "left" | "right" | "unknown";
    notes: string | null;
    reported_at: string;
  } | null;
  processing: {
    reference_status:
      | "not_required"
      | "missing"
      | "needs_processing"
      | "review_required";
    reference_recording: { id: string; name: string } | null;
    saved_runs: number;
    latest_run_id: string | null;
  };
};
export type NativeInspection = {
  recording: NativeRecording;
  processing: null;
  reference: null;
  review: NativeReview;
  manifest: {
    started_elapsed_ns: string;
    source: "android_sensor_manager_v2" | "ios_core_motion_v3";
    coordinate_frame: "android_device_natural" | "core_motion_device";
    context: {
      recording_kind: string;
      recording_group_id?: string;
      recording_group_name?: string;
      surface: string;
      slope: string;
      vehicle_kind?: "motorcycle";
      preset_id?: string;
      rc_model?: string;
      mount_method: string;
      mount_orientation: string;
    };
    device?: { model?: string; native_adapter_version?: string };
    channels: Record<
      NativeChannel,
      {
        availability: string;
        unit: string;
        sampling_period_us: number;
        value_layout: string[];
      }
    >;
  };
};
export type NativeWindow = {
  unit?: string;
  signal_space?: string;
  channel: NativeChannel;
  start_ms: number;
  end_ms: number;
  events: NativeEvent[];
};
