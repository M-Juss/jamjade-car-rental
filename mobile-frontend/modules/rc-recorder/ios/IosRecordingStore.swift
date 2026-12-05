import CryptoKit
import Foundation

struct IosRecordingManifest: Codable {
  var protocol_version = 3
  var source = IosRecordingProtocol.source
  var coordinate_frame = "core_motion_device"
  var measurement_layout = [
    "accelerometer": "x,y,z;g;includes_gravity_response",
    "gyroscope": "x,y,z;rad/s",
    "device_motion": "gravity.x,y,z;g|userAcceleration.x,y,z;g|rotationRate.x,y,z;rad/s|attitude.quaternion.x,y,z,w;unitless;xArbitraryZVertical",
  ]
  var timestamp_contract = "sensor_timestamp_s:original_CoreMotion_Double_seconds_since_boot;received_elapsed_ns:sleep_inclusive_relative_receipt_decimal_integer;independent_clock_domains"
  var requested_hz = 50
  var gap_threshold_ms = 250
  var calibration_accepted = false
  let id: String
  let started_at: String
  var ended_at: String? = nil
  var state = "recording"
  var stop_reason: String? = nil
  var duration_ms = 0.0
  var unknown_tail = false
  var integrity = "checkpointed"
  var channels = Dictionary(uniqueKeysWithValues: IosRecordingProtocol.channels.map { ($0, IosChannelSummary()) })
  var frames = [String: Int]()
  var hashes = [String: String]()
}

// The library receives summaries. Explicit transfer separately exports bounded authenticated frames.
struct IosSavedRecording: Codable {
  let id: String
  let started_at: String?
  let state: String
  let stop_reason: String?
  let duration_ms: Double
  let unknown_tail: Bool
  let integrity: String
  let channels: [String: IosChannelSummary]
  init(_ manifest: IosRecordingManifest) {
    id = manifest.id; started_at = manifest.started_at; state = manifest.state
    stop_reason = manifest.stop_reason; duration_ms = manifest.duration_ms
    unknown_tail = manifest.unknown_tail; integrity = manifest.integrity; channels = manifest.channels
  }
  init(unavailable id: String) {
    self.id = id; started_at = nil; state = "unavailable"; stop_reason = nil
    duration_ms = 0; unknown_tail = true; integrity = "unavailable"; channels = [:]
  }
}

final class IosRecordingStore {
  let root: URL
  let owner: String
  let key: SymmetricKey
  private let encoder: JSONEncoder = {
    let encoder = JSONEncoder(); encoder.outputFormatting = [.sortedKeys]; return encoder
  }()
  init(root: URL, owner: String, key: SymmetricKey) throws {
    self.root = root; self.owner = owner; self.key = key
    try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    try IosRecordingFrames.protect(root, directory: true)
  }
  func ids() throws -> [String] {
    try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: [.isSymbolicLinkKey])
      .filter { UUID(uuidString: $0.lastPathComponent)?.uuidString.lowercased() == $0.lastPathComponent &&
        (try? $0.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink) == false }
      .map(\.lastPathComponent).sorted()
  }
  func directory(_ id: String) throws -> URL {
    guard UUID(uuidString: id)?.uuidString.lowercased() == id else { throw IosRecordingIssue.invalid }
    let url = root.appendingPathComponent(id, isDirectory: true)
    if FileManager.default.fileExists(atPath: url.path),
       (try url.resourceValues(forKeys: [.isSymbolicLinkKey])).isSymbolicLink == true { throw IosRecordingIssue.invalid }
    return url
  }
  func aad(_ id: String, _ channel: String) -> String { "jamjade/ios3/\(owner)/\(id)/\(channel)" }
  func save(_ manifest: IosRecordingManifest) throws {
    let directory = try directory(manifest.id)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    try IosRecordingFrames.protect(directory, directory: true)
    let data = try encoder.encode(manifest)
    let sealed = try IosRecordingFrames.frame(data, key: key, aad: aad(manifest.id, "manifest"), index: 0)
    let url = directory.appendingPathComponent("manifest.enc")
    try (IosRecordingFrames.magic + sealed).write(to: url, options: .atomic)
    try IosRecordingFrames.protect(url)
    let handle = try FileHandle(forWritingTo: url)
    defer { try? handle.close() }
    try handle.synchronize()
  }
  func read(_ id: String) throws -> IosRecordingManifest {
    var payload = Data()
    let scan = try IosRecordingFrames.scan(try directory(id).appendingPathComponent("manifest.enc"), key: key, aad: aad(id, "manifest")) {
      guard payload.count + $0.count <= IosRecordingFrames.maximum else { throw IosRecordingIssue.invalid }
      payload.append($0)
    }
    guard scan.frames == 1, !scan.truncated else { throw IosRecordingIssue.invalid }
    let manifest = try JSONDecoder().decode(IosRecordingManifest.self, from: payload)
    guard manifest.id == id, manifest.protocol_version == 3, manifest.source == IosRecordingProtocol.source else { throw IosRecordingIssue.invalid }
    return manifest
  }
  func bytes() throws -> Int {
    guard let iterator = FileManager.default.enumerator(at: root, includingPropertiesForKeys: [.fileSizeKey, .isSymbolicLinkKey]) else { throw IosRecordingIssue.storage }
    var count = 0
    for case let url as URL in iterator {
      let values = try url.resourceValues(forKeys: [.fileSizeKey, .isSymbolicLinkKey])
      guard values.isSymbolicLink != true else { throw IosRecordingIssue.invalid }
      count += values.fileSize ?? 0
    }
    return count
  }
  func checkSpace() throws {
    let free = (try FileManager.default.attributesOfFileSystem(forPath: root.path)[.systemFreeSize] as? NSNumber)?.int64Value ?? 0
    guard free >= IosRecordingProtocol.reserveBytes, try bytes() < IosRecordingProtocol.accountBytes else { throw IosRecordingIssue.storage }
  }
  func list(excluding active: String? = nil) throws -> [IosSavedRecording] {
    let records = try ids().filter { $0 != active }.map { id -> IosSavedRecording in
      do {
        let manifest = try read(id)
        if manifest.state == "recording" || (manifest.unknown_tail && manifest.integrity != "recovered") { return IosSavedRecording(try verify(id, recover: true)) }
        return IosSavedRecording(manifest)
      } catch { return IosSavedRecording(unavailable: id) }
    }
    return records.sorted { ($0.started_at ?? "") > ($1.started_at ?? "") }
  }
  func remove(_ id: String) throws { try FileManager.default.removeItem(at: directory(id)) }

  func verify(_ id: String, recover: Bool) throws -> IosRecordingManifest {
    var manifest = try read(id)
    let recovering = manifest.state == "recording" || manifest.unknown_tail
    guard !recovering || recover else { throw IosRecordingIssue.busy }
    var frames = [String: Int](), hashes = [String: String](), summaries = [String: IosChannelSummary]()
    var lastReceipt: UInt64 = 0
    for channel in IosRecordingProtocol.channels + ["events"] {
      var digest = SHA256(), summary = IosChannelSummary(), previousSequence = -1, previousReceipt: UInt64 = 0
      var previousSource: Double?
      let url = try directory(id).appendingPathComponent(channel + ".enc")
      var scan = IosRecordingFrames.Scan(frames: 0, bytes: 0, truncated: false)
      if FileManager.default.fileExists(atPath: url.path) {
        scan = try IosRecordingFrames.scan(url, key: key, aad: aad(id, channel)) { data in
          digest.update(data: data)
          guard data.last == 10 else { throw IosRecordingIssue.invalid }
          for line in data.split(separator: 10) {
            if channel == "events" {
              let event = try JSONDecoder().decode(IosRecordingEvent.self, from: Data(line))
              guard UInt64(event.elapsed_ns) != nil else { throw IosRecordingIssue.invalid }
              continue
            }
            let row = try JSONDecoder().decode(IosOriginalRow.self, from: Data(line))
            guard row.sequence > previousSequence, row.values.count == IosRecordingProtocol.widths[channel],
              row.values.allSatisfy(\.isFinite), row.sensor_timestamp_s.isFinite, row.sensor_timestamp_s >= 0,
              let receipt = UInt64(row.received_elapsed_ns), receipt >= previousReceipt,
              receipt <= 600_000_000_000, row.segment >= 0 else { throw IosRecordingIssue.invalid }
            summary.invalid_count += row.sequence - previousSequence - 1
            summary.count += 1
            if row.background { summary.background_count += 1 }
            if row.flags.contains("duplicate_timestamp") { summary.duplicate_count += 1 }
            if row.flags.contains("backward_timestamp") { summary.backward_count += 1 }
            if row.flags.contains("receipt_gap") || row.flags.contains("source_gap") { summary.gaps += 1 }
            summary.segments = max(summary.segments, row.segment + 1)
            let sourceGap = previousSource.map { max(0, row.sensor_timestamp_s - $0) * 1000 } ?? 0
            summary.max_gap_ms = max(summary.max_gap_ms, Double(receipt - previousReceipt) / 1_000_000, sourceGap)
            previousSequence = row.sequence; previousReceipt = receipt
            previousSource = row.sensor_timestamp_s
            lastReceipt = max(lastReceipt, receipt)
          }
        }
      }
      if scan.truncated && !recovering { throw IosRecordingIssue.invalid }
      frames[channel] = scan.frames
      hashes[channel] = digest.finalize().map { String(format: "%02x", $0) }.joined()
      if !recovering {
        guard manifest.frames[channel, default: 0] == scan.frames, manifest.hashes[channel] == hashes[channel] else { throw IosRecordingIssue.invalid }
      }
      if channel != "events" { summaries[channel] = summary }
    }
    if recovering {
      manifest.state = "interrupted"; manifest.stop_reason = "runtime_lost"
      manifest.ended_at = nil; manifest.duration_ms = Double(lastReceipt) / 1_000_000
      manifest.unknown_tail = true; manifest.integrity = "recovered"
      manifest.channels = summaries; manifest.frames = frames; manifest.hashes = hashes
    } else {
      manifest.integrity = "verified"
    }
    try save(manifest)
    return manifest
  }
}

final class IosRecordingWriter {
  let store: IosRecordingStore
  private(set) var manifest: IosRecordingManifest
  private var buffers = [String: Data]()
  private var digests = [String: SHA256]()
  private var ledgers = Dictionary(uniqueKeysWithValues: IosRecordingProtocol.channels.map { ($0, IosRecordingLedger()) })
  private var writtenBytes = 0
  private var failed = false
  private let encoder: JSONEncoder = { let e = JSONEncoder(); e.outputFormatting = [.sortedKeys]; return e }()
  init(store: IosRecordingStore, date: String) throws {
    self.store = store
    try store.checkSpace()
    guard try store.ids().count < IosRecordingProtocol.maximumRecords else { throw IosRecordingIssue.storage }
    manifest = IosRecordingManifest(id: UUID().uuidString.lowercased(), started_at: date)
    try store.save(manifest)
  }
  func receive(channel: String, timestamp: Double, receipt: UInt64, values: [Double], background: Bool) throws {
    guard !failed, IosRecordingProtocol.channels.contains(channel), receipt <= 600_000_000_000 else { throw IosRecordingIssue.invalid }
    let (row, event) = ledgers[channel]!.receive(channel: channel, timestamp: timestamp, receipt: receipt, values: values, background: background)
    if let row { try append(encoder.encode(row), channel: channel) }
    if let event { try journal(event) }
  }
  func journal(_ event: IosRecordingEvent) throws { try append(encoder.encode(event), channel: "events") }
  private func append(_ data: Data, channel: String) throws {
    if buffers[channel, default: Data()].count + data.count + 1 > 32_768 { try flush(channel) }
    buffers[channel, default: Data()].append(data)
    buffers[channel]!.append(10)
  }
  private func flush(_ channel: String) throws {
    guard !failed else { throw IosRecordingIssue.storage }
    let data = buffers[channel, default: Data()]
    guard !data.isEmpty else { return }
    guard writtenBytes + data.count < IosRecordingProtocol.maximumBytes else { failed = true; throw IosRecordingIssue.storage }
    do {
      try IosRecordingFrames.append(data, to: store.directory(manifest.id).appendingPathComponent(channel + ".enc"),
        key: store.key, aad: store.aad(manifest.id, channel), index: manifest.frames[channel, default: 0])
      manifest.frames[channel, default: 0] += 1
      var digest = digests[channel, default: SHA256()]; digest.update(data: data); digests[channel] = digest
      writtenBytes += data.count; buffers[channel] = Data()
    } catch { failed = true; throw error }
  }
  func checkpoint(receipt: UInt64) throws {
    try store.checkSpace()
    for channel in IosRecordingProtocol.channels + ["events"] { try flush(channel) }
    manifest.duration_ms = Double(receipt) / 1_000_000
    manifest.channels = ledgers.mapValues(\.summary)
    for channel in IosRecordingProtocol.channels + ["events"] {
      manifest.hashes[channel] = digests[channel, default: SHA256()].finalize().map { String(format: "%02x", $0) }.joined()
    }
    try store.save(manifest)
  }
  func finish(reason: String, receipt: UInt64, date: String) throws {
    for channel in IosRecordingProtocol.channels {
      if let event = ledgers[channel]!.finish(receipt: receipt, channel: channel) { try journal(event) }
    }
    try journal(IosRecordingEvent(kind: reason, elapsed_ns: String(receipt)))
    try checkpoint(receipt: receipt)
    manifest.state = reason == "completed" ? "completed" : reason == "user_stopped" ? "stopped" : "interrupted"
    manifest.stop_reason = reason; manifest.ended_at = date
    try store.save(manifest)
  }
  func summary() -> IosSavedRecording {
    var value = manifest
    value.channels = ledgers.mapValues(\.summary)
    return IosSavedRecording(value)
  }
}
