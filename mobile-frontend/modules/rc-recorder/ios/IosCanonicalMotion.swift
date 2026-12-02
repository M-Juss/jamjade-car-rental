import Foundation

enum IosSharedMotionIssue: Error, LocalizedError {
  case access, unavailable, reference, interrupted, storage, destination
  var errorDescription: String? {
    switch self {
    case .access: return "Open Telematics and start again after checking account access."
    case .unavailable: return "Motion access is unavailable. Run device setup again."
    case .reference: return "Repeat stationary and forward calibration on this phone before monitoring."
    case .interrupted: return "Motion readings were interrupted. Park safely and retry."
    case .storage: return "Motion storage is unavailable. Reconnect and finish pending transfer."
    case .destination: return "The monitoring connection could not be verified."
    }
  }
}

enum IosCanonicalMotion {
  static let source = "ios_core_motion_canonical_v1"
  static let gravity = 9.80665
  // Apple userAcceleration is linear acceleration and gravity points down.
  // The shared pipeline expects proper acceleration with gravity pointing up.
  static func acceleration(user: [Double], down: [Double]) throws -> [Double] {
    guard user.count == 3, down.count == 3, (user + down).allSatisfy(\.isFinite) else { throw IosSharedMotionIssue.interrupted }
    return (0..<3).map { (user[$0] - down[$0]) * gravity } + down.map { -$0 * gravity }
  }
}

struct IosMotionTimeline {
  private var anchorSource: Double?
  private var anchorReceipt: UInt64 = 0
  private var previousSource: [Double?] = [nil, nil]
  private var previousReceipt: [UInt64?] = [nil, nil]
  private var needsAnchor = false
  mutating func project(channel: Int, timestamp: Double, receipt: UInt64) -> (ns: UInt64, reset: Bool)? {
    guard (0...1).contains(channel), timestamp.isFinite, timestamp >= 0, receipt <= 28_800_000_000_000 else { return nil }
    if let previous = previousSource[channel], timestamp <= previous { needsAnchor = true; return nil }
    let receiptGap = previousReceipt[channel].map { receipt >= $0 && receipt - $0 > 250_000_000 } ?? false
    let sourceGap = previousSource[channel].map { timestamp - $0 > 0.25 } ?? false
    let reset = needsAnchor || receiptGap || sourceGap
    if anchorSource == nil || reset { anchorSource = timestamp; anchorReceipt = receipt; needsAnchor = false }
    let delta = (timestamp - anchorSource!) * 1_000_000_000
    guard delta.isFinite, abs(delta) <= 28_801_000_000_000 else { needsAnchor = true; return nil }
    let mapped = Int64(anchorReceipt) + Int64(delta.rounded())
    guard mapped >= 0, UInt64(mapped) <= receipt + 50_000_000 else { needsAnchor = true; return nil }
    previousSource[channel] = timestamp; previousReceipt[channel] = receipt
    return (UInt64(mapped), reset)
  }
}

// A bounded, native 50 Hz common grid for the existing foreground accumulator.
struct IosCalibrationGrid {
  private struct Point { let ns: UInt64; let values: [Double] }
  private var channels = [[Point](), [Point]()]
  private var grid: UInt64 = 0
  mutating func reset(at ns: UInt64) {
    channels = [[], []]; grid = ((ns + 19_999_999) / 20_000_000) * 20_000_000
  }
  mutating func accept(channel: Int, ns: UInt64, values: [Double]) -> [[Double]] {
    channels[channel].append(Point(ns: ns, values: values))
    if channels[channel].count > 16 { channels[channel].removeFirst(channels[channel].count - 16) }
    guard let a = channels[0].first, let b = channels[1].first,
      let lastA = channels[0].last, let lastB = channels[1].last else { return [] }
    let earliest = max(a.ns, b.ns)
    if earliest > grid { grid = ((earliest + 19_999_999) / 20_000_000) * 20_000_000 }
    var result = [[Double]]()
    while grid <= min(lastA.ns, lastB.ns) {
      var samples = [[Double]]()
      for axis in 0...1 {
        while channels[axis].count > 1 && channels[axis][1].ns <= grid { channels[axis].removeFirst() }
        let first = channels[axis][0]
        if first.ns == grid { samples.append(first.values) }
        else if first.ns < grid, channels[axis].count > 1, channels[axis][1].ns - first.ns <= 60_000_000 {
          let next = channels[axis][1], fraction = Double(grid - first.ns) / Double(next.ns - first.ns)
          samples.append(first.values.indices.map { (1 - fraction) * first.values[$0] + fraction * next.values[$0] })
        }
      }
      if samples.count == 2 {
        result.append([Double(grid) / 1_000_000] + Array(samples[0].prefix(3)) + samples[1] + Array(samples[0].suffix(3)))
      }
      grid += 20_000_000
    }
    return result
  }
}
