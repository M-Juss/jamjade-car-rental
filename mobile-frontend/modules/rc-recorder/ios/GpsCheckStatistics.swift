import Foundation

struct GpsCheckStatistics {
  var enabled = false
  private var count = 0
  private var backgroundCount = 0
  private var lastElapsed = 0.0
  private var maxGapMs = 0.0
  private var accuracy: Double?

  init(enabled: Bool = false) { self.enabled = enabled }

  mutating func receive(elapsed: Double, background: Bool, accuracy meters: Double) {
    guard enabled, elapsed.isFinite, elapsed >= lastElapsed, meters.isFinite, meters >= 0 else { return }
    maxGapMs = max(maxGapMs, (elapsed - lastElapsed) * 1000)
    lastElapsed = elapsed
    accuracy = meters
    count += 1
    if background { backgroundCount += 1 }
  }

  func snapshot(elapsed: Double) -> [String: Any] {
    ["enabled": enabled, "fix_count": count, "background_fix_count": backgroundCount,
     "max_gap_ms": enabled ? max(maxGapMs, max(0, elapsed - lastElapsed) * 1000) : 0.0,
     "last_accuracy_m": accuracy.map { $0 as Any } ?? NSNull()]
  }
}
