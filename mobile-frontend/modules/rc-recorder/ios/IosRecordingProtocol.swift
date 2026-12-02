import Foundation

enum IosRecordingIssue: Error, LocalizedError {
  case invalid, unavailable, storage, access, busy
  var errorDescription: String? {
    switch self {
    case .invalid: return "The saved recording could not be verified. Its files were kept."
    case .unavailable: return "Recording is unavailable on this device. Check motion and location access."
    case .storage: return "Recording stopped because its storage limit was reached. Saved files were kept."
    case .access: return "Open Data Collection and verify your research account again."
    case .busy: return "Stop the current check or recording first."
    }
  }
}

enum IosRecordingProtocol {
  static let source = "ios_core_motion_v3"
  static let channels = ["accelerometer", "gyroscope", "device_motion"]
  static let widths = ["accelerometer": 3, "gyroscope": 3, "device_motion": 13]
  static let duration = 600.0
  static let gapNs: UInt64 = 250_000_000
  static let maximumBytes = 64 * 1024 * 1024
  static let accountBytes = 256 * 1024 * 1024
  static let reserveBytes = 64 * 1024 * 1024
  static let maximumRecords = 100
}

// Original Core Motion Double timestamps retain their own clock domain. Receipt
// time is a separate, sleep-inclusive interval relative to this recording only.
struct IosOriginalRow: Codable {
  let sequence: Int
  let sensor_timestamp_s: Double
  let received_elapsed_ns: String
  let values: [Double]
  let background: Bool
  let segment: Int
  let flags: [String]
}

struct IosRecordingEvent: Codable {
  let kind: String
  let elapsed_ns: String
  var channel: String? = nil
  var sequence: Int? = nil
  var from_elapsed_ns: String? = nil
  var source_gap_s: Double? = nil
}

struct IosChannelSummary: Codable {
  var count = 0
  var background_count = 0
  var invalid_count = 0
  var duplicate_count = 0
  var backward_count = 0
  var gaps = 0
  var max_gap_ms = 0.0
  var segments = 0
}

struct IosRecordingLedger {
  private var nextSequence = 0
  private var lastSource: Double?
  private var lastReceipt: UInt64 = 0
  private var segment = 0
  private(set) var summary = IosChannelSummary()

  mutating func receive(channel: String, timestamp: Double, receipt: UInt64, values: [Double], background: Bool) -> (IosOriginalRow?, IosRecordingEvent?) {
    let sequence = nextSequence
    nextSequence += 1
    guard timestamp.isFinite, timestamp >= 0, values.count == IosRecordingProtocol.widths[channel], values.allSatisfy(\.isFinite), receipt >= lastReceipt else {
      summary.invalid_count += 1
      segment += 1
      return (nil, IosRecordingEvent(kind: "invalid_sample", elapsed_ns: String(receipt), channel: channel, sequence: sequence))
    }
    var flags = [String]()
    let receiptGap = receipt - lastReceipt
    let sourceGap = lastSource.map { timestamp - $0 }
    if receiptGap > IosRecordingProtocol.gapNs { flags.append("receipt_gap") }
    if let delta = sourceGap {
      if delta == 0 { flags.append("duplicate_timestamp"); summary.duplicate_count += 1 }
      if delta < 0 { flags.append("backward_timestamp"); summary.backward_count += 1 }
      if delta > 0.25 { flags.append("source_gap") }
    }
    let gapMs = max(Double(receiptGap) / 1_000_000, max(0, sourceGap ?? 0) * 1000)
    summary.max_gap_ms = max(summary.max_gap_ms, gapMs)
    let hasGap = flags.contains("receipt_gap") || flags.contains("source_gap")
    if hasGap { summary.gaps += 1 }
    if !flags.isEmpty { segment += 1 }
    summary.count += 1
    if background { summary.background_count += 1 }
    summary.segments = segment + 1
    let event = hasGap ? IosRecordingEvent(kind: "delivery_gap", elapsed_ns: String(receipt), channel: channel,
      sequence: sequence, from_elapsed_ns: String(lastReceipt), source_gap_s: sourceGap) : nil
    lastSource = timestamp
    lastReceipt = receipt
    return (IosOriginalRow(sequence: sequence, sensor_timestamp_s: timestamp, received_elapsed_ns: String(receipt),
      values: values, background: background, segment: segment, flags: flags), event)
  }

  mutating func finish(receipt: UInt64, channel: String) -> IosRecordingEvent? {
    guard receipt >= lastReceipt, receipt - lastReceipt > IosRecordingProtocol.gapNs else { return nil }
    summary.gaps += 1
    summary.max_gap_ms = max(summary.max_gap_ms, Double(receipt - lastReceipt) / 1_000_000)
    return IosRecordingEvent(kind: "missing_tail", elapsed_ns: String(receipt), channel: channel, from_elapsed_ns: String(lastReceipt))
  }
}

// A shared native exclusion boundary: optional JS modules cannot start both
// collectors concurrently or satisfy Android calibration capability checks.
enum IosMotionRuntime {
  private static let mutex = NSLock()
  private static var owner: String?
  static func acquire(_ candidate: String) throws {
    mutex.lock(); defer { mutex.unlock() }
    guard owner == nil else { throw IosRecordingIssue.busy }
    owner = candidate
  }
  static func release(_ candidate: String) {
    mutex.lock(); defer { mutex.unlock() }
    if owner == candidate { owner = nil }
  }
}
