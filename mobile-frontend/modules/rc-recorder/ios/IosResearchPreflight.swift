import Foundation

struct IosRestStatistics {
  var count = 0
  var first: UInt64 = 0, last: UInt64 = 0, gap: UInt64 = 0
  var mean = [0.0, 0.0, 0.0], m2 = [0.0, 0.0, 0.0], squared = 0.0
  mutating func add(_ values: [Double], time: UInt64) {
    if count == 0 { first = time } else { gap = max(gap, time - last) }
    last = time; count += 1
    for axis in 0..<3 {
      let delta = values[axis] - mean[axis]; mean[axis] += delta / Double(count)
      m2[axis] += delta * (values[axis] - mean[axis]); squared += values[axis] * values[axis]
    }
  }
  var json: [String: Any] { ["count": count, "rejected_count": 0, "mean": mean,
    "std": m2.map { sqrt(max(0, $0) / Double(max(1, count - 1))) }, "rms": sqrt(squared / Double(max(1, count))),
    "rate_hz": last > first ? Double(count - 1) * 1e9 / Double(last - first) : 0, "max_gap_ms": Double(gap) / 1e6] }
}

struct IosResearchPreflight {
  let mount: String, clock: String, consentedAt: String, consentNs: UInt64
  var preset = "mn82s_roof_v1"
  var acceleration = IosRestStatistics(), rotation = IosRestStatistics()
  var last: [String: UInt64] = [:]
  var source: [String: Double] = [:]
  var baseline: [Double]?
  var moving = false
  var evidence: [String: Any]?
  var steady: UInt64 {
    guard acceleration.count > 1, rotation.count > 1 else { return 0 }
    let start = max(acceleration.first, rotation.first), end = min(acceleration.last, rotation.last)
    return end > start ? end - start : 0
  }
  mutating func receive(_ channel: String, timestamp: Double, values: [Double], now: UInt64) {
    guard channel == "accelerometer" || channel == "gyroscope", evidence == nil else { return }
    defer { last[channel] = now; source[channel] = timestamp }
    if values.count != 3 || !values.allSatisfy(\.isFinite) || !timestamp.isFinite || timestamp <= (source[channel] ?? -1)
      || last.values.contains(where: { now > $0 && now - $0 > 250_000_000 }) {
      reset(); return
    }
    let canonical = channel == "accelerometer" ? values.map { -9.80665 * $0 } : values
    if channel == "accelerometer", baseline == nil { baseline = canonical }
    let comparison = channel == "accelerometer" ? zip(canonical, baseline ?? canonical).map { $0.0 - $0.1 } : canonical
    let limit = channel == "accelerometer" ? 0.5 : 0.1
    if comparison.reduce(0, { $0 + $1 * $1 }) > limit * limit { reset(); moving = true; return }
    if channel == "accelerometer" { acceleration.add(canonical, time: now) } else { rotation.add(canonical, time: now) }
    guard steady >= 5_000_000_000 else { return }
    let start = min(acceleration.first, rotation.first), end = max(acceleration.last, rotation.last)
    let consentDate = ISO8601DateFormatter().date(from: consentedAt) ?? Date()
    evidence = ["id": UUID().uuidString.lowercased(), "mount_version_id": mount, "clock_context_id": clock,
      "consent_version": preset == "motorcycle_portrait_v1" ? "motorcycle-preflight-v1" : "rc-preflight-v1", "consented_at": consentedAt,
      "started_at": ISO8601DateFormatter().string(from: consentDate.addingTimeInterval(Double(start - consentNs) / 1e9)),
      "start_elapsed_ns": String(start), "end_elapsed_ns": String(end), "window_ms": Double(end - start) / 1e6,
      "summary_method_version": "rest-welford-v1", "criteria_version": NSNull(), "holder_locked": true,
      (preset == "motorcycle_portrait_v1" ? "portrait_mount_confirmed" : "phone_top_forward"): true,
      (preset == "motorcycle_portrait_v1" ? "vehicle_still" : "rc_still"): true,
      "measurements": ["accelerometer": acceleration.json, "gyroscope": rotation.json],
      "checks": ["sensors": "passed", "timing": "inconclusive", "orientation": "inconclusive", "stability": "inconclusive"], "result": "inconclusive"]
  }
  private mutating func reset() { acceleration = .init(); rotation = .init(); baseline = nil; moving = false }
}
