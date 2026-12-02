import Foundation

// Timing/count summaries only. No vectors, original streams or device identity.
struct MotionCheckStatistics {
  var count = 0
  var backgroundCount = 0
  var invalidCount = 0
  var staleCount = 0
  var clockDrops = 0
  var gaps = 0
  var maxGapMs = 0.0
  private var last: Double?
  private var lastDelivery = 0.0

  mutating func receive(timestamp: Double, now: Double, started: Double, deliveryElapsed: Double, background: Bool, valid: Bool) {
    guard timestamp.isFinite, now.isFinite, deliveryElapsed.isFinite, deliveryElapsed >= lastDelivery, valid else { invalidCount += 1; return }
    guard timestamp >= started, timestamp <= now + 0.05, now - timestamp <= 0.25 else {
      staleCount += 1
      return
    }
    guard last == nil || timestamp > last! else { clockDrops += 1; return }
    // Receipt gaps use a continuous clock, so sleep cannot disappear from the report.
    let gap = max((timestamp - (last ?? started)) * 1000, (deliveryElapsed - lastDelivery) * 1000)
    maxGapMs = max(maxGapMs, gap)
    if gap > 250 { gaps += 1 }
    last = timestamp
    lastDelivery = deliveryElapsed
    count += 1
    if background { backgroundCount += 1 }
  }

  func snapshot(elapsed: Double) -> [String: Any] {
    let tail = max(0, (elapsed - lastDelivery) * 1000)
    return [
      "count": count, "background_count": backgroundCount,
      "invalid_count": invalidCount, "stale_count": staleCount, "clock_drops": clockDrops,
      "gaps": gaps + (tail > 250 ? 1 : 0), "max_gap_ms": max(maxGapMs, tail),
    ]
  }
}
