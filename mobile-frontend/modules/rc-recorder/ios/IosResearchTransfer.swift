import CryptoKit
import Foundation

// Authenticated metadata and bounded plaintext exports. Original encrypted streams
// remain unchanged; neither account credentials nor GPS coordinates enter this store.
extension IosRecordingStore {
  static func json(_ value: Any) throws -> String {
    String(decoding: try JSONSerialization.data(withJSONObject: value, options: [.sortedKeys, .withoutEscapingSlashes]), as: UTF8.self)
  }
  static func hash(_ value: Data) -> String { SHA256.hash(data: value).map { String(format: "%02x", $0) }.joined() }
  // JS transports the identity, never the authoritative floating-point summaries.
  // Decimal formatting can change across JSON/JS without changing the measurement.
  static func bindCollection(_ input: [String: Any], checked: [String: Any], preset: String) throws -> [String: Any] {
    guard var collection = input["collection"] as? [String: Any],
      let supplied = collection["preflight"] as? [String: Any],
      let session = collection["session"] as? [String: Any], let mount = collection["mount"] as? [String: Any],
      let context = input["context"] as? [String: Any], context["consent"] as? Bool == true,
      context["gps_consent"] as? Bool == true, checked["result"] as? String == "inconclusive",
      ["mn82s_roof_v1", "motorcycle_portrait_v1"].contains(preset),
      checked["consent_version"] as? String == (preset == "motorcycle_portrait_v1" ? "motorcycle-preflight-v1" : "rc-preflight-v1"),
      session["preset_id"] as? String == preset, mount["preset_id"] as? String == preset,
      context["preset_id"] as? String == preset,
      let mountId = mount["id"] as? String, UUID(uuidString: mountId) != nil,
      let sessionId = session["id"] as? String, UUID(uuidString: sessionId) != nil,
      checked["mount_version_id"] as? String == mountId, mount["research_session_id"] as? String == sessionId else { throw IosRecordingIssue.invalid }
    for field in ["id", "mount_version_id", "clock_context_id", "consent_version"] {
      guard let original = checked[field] as? String, supplied[field] as? String == original else { throw IosRecordingIssue.invalid }
    }
    // Always seal the original native result, even if JS altered a summary value.
    collection["preflight"] = checked
    var staged = input; staged["collection"] = collection
    return staged
  }
  func metadata(_ id: String) throws -> [String: Any] {
    let data = try readDocument(at: directory(id).appendingPathComponent("collection.enc"), aad: aad(id, "collection"))
    return try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
  }
  func saveMetadata(_ id: String, value: [String: Any]) throws {
    try writeDocument(try JSONSerialization.data(withJSONObject: value, options: [.sortedKeys, .withoutEscapingSlashes]),
      at: directory(id).appendingPathComponent("collection.enc"), aad: aad(id, "collection"))
  }
  func readLibrary() throws -> String {
    let url = root.appendingPathComponent("library.enc")
    if !FileManager.default.fileExists(atPath: url.path) { return "{}" }
    return String(decoding: try readDocument(at: url, aad: "jamjade/ios3/\(owner)/library"), as: UTF8.self)
  }
  func saveLibrary(_ value: String) throws {
    let data = Data(value.utf8)
    guard data.count <= 1_048_576, (try JSONSerialization.jsonObject(with: data)) is [String: Any] else { throw IosRecordingIssue.invalid }
    try writeDocument(data, at: root.appendingPathComponent("library.enc"), aad: "jamjade/ios3/\(owner)/library")
  }
  private func readDocument(at url: URL, aad: String) throws -> Data {
    var data = Data()
    let scan = try IosRecordingFrames.scan(url, key: key, aad: aad) { block in
      guard data.count + block.count <= 1_048_576 else { throw IosRecordingIssue.invalid }
      data.append(block)
    }
    guard !scan.truncated else { throw IosRecordingIssue.invalid }
    return data
  }
  private func writeDocument(_ data: Data, at url: URL, aad: String) throws {
    guard data.count <= 1_048_576 else { throw IosRecordingIssue.storage }
    try checkSpace()
    var sealed = IosRecordingFrames.magic
    for (index, offset) in stride(from: 0, to: data.count, by: IosRecordingFrames.maximum).enumerated() {
      sealed.append(try IosRecordingFrames.frame(data.subdata(in: offset..<min(data.count, offset + IosRecordingFrames.maximum)), key: key, aad: aad, index: index))
    }
    try sealed.write(to: url, options: .atomic)
    try IosRecordingFrames.protect(url)
    let handle = try FileHandle(forWritingTo: url)
    defer { try? handle.close() }
    try handle.synchronize()
  }
  func exportChunk(_ id: String, channel: String, index: Int) throws -> String {
    guard IosRecordingProtocol.channels.contains(channel) || channel == "events", index >= 0, index < 10000 else { throw IosRecordingIssue.invalid }
    let manifest = try read(id)
    guard manifest.state != "recording", index < manifest.frames[channel, default: 0] else { throw IosRecordingIssue.invalid }
    let payload = try IosRecordingFrames.readFrame(directory(id).appendingPathComponent(channel + ".enc"), key: key, aad: aad(id, channel), index: index)
    return String(decoding: payload, as: UTF8.self)
  }
  func exportManifest(_ id: String) throws -> String {
    let raw = try verify(id, recover: true)
    let metadata = try metadata(id)
    // Cache the immutable transfer manifest. Later observation/receipt revisions
    // cannot change identity or make a resumable server upload conflict.
    let cache = try directory(id).appendingPathComponent("transfer-manifest.enc")
    let cacheAAD = aad(id, "transfer-manifest")
    if FileManager.default.fileExists(atPath: cache.path) {
      let json = String(decoding: try readDocument(at: cache, aad: cacheAAD), as: UTF8.self)
      return try Self.json(["manifest_json": json, "manifest_sha256": Self.hash(Data(json.utf8))])
    }
    guard let context = metadata["context"] as? [String: Any], let collection = metadata["collection"] as? [String: Any],
      let session = collection["session"] as? [String: Any], let mount = collection["mount"] as? [String: Any],
      let preflight = collection["preflight"] as? [String: Any] else { throw IosRecordingIssue.invalid }
    var chunks = [[String: Any]](), origin = Double.infinity
    for channel in IosRecordingProtocol.channels + ["events"] {
      guard raw.frames[channel, default: 0] > 0 else { continue }
      var index = 0
      let scan = try IosRecordingFrames.scan(directory(id).appendingPathComponent(channel + ".enc"), key: key, aad: aad(id, channel)) { payload in
        let lines = payload.split(separator: 10)
        guard !lines.isEmpty else { throw IosRecordingIssue.invalid }
        for line in lines where channel != "events" {
          let row = try JSONDecoder().decode(IosOriginalRow.self, from: Data(line))
          origin = min(origin, row.sensor_timestamp_s)
        }
        chunks.append(["channel": channel, "chunk_index": index, "sealed": true, "event_count": lines.count,
          "logical_bytes": payload.count, "sha256": Self.hash(payload)])
        index += 1
      }
      guard scan.frames == raw.frames[channel], !scan.truncated || raw.unknown_tail else { throw IosRecordingIssue.invalid }
    }
    guard origin.isFinite else { throw IosRecordingIssue.invalid }
    let binding: [String: Any] = ["contract_version": "rc-collection-v1", "research_session_id": (session["id"] ?? NSNull()),
      "mount_version_id": (mount["id"] ?? NSNull()), "preflight_id": (preflight["id"] ?? NSNull()), "clock_context_id": (preflight["clock_context_id"] ?? NSNull()),
      "catalog_version": (collection["catalog_version"] ?? NSNull()), "protocol_code": (collection["protocol_code"] ?? NSNull()), "protocol_sha256": (collection["protocol_sha256"] ?? NSNull())]
    let channels: [String: Any] = [
      "accelerometer": ["unit": "g", "availability": "available", "value_layout": ["x", "y", "z"]],
      "gyroscope": ["unit": "rad/s", "availability": "available", "value_layout": ["x", "y", "z"]],
      "device_motion": ["unit": "core_motion_composite", "availability": "available", "value_layout": ["gravity.x", "gravity.y", "gravity.z", "userAcceleration.x", "userAcceleration.y", "userAcceleration.z", "rotationRate.x", "rotationRate.y", "rotationRate.z", "quaternion.x", "quaternion.y", "quaternion.z", "quaternion.w"]],
    ]
    let manifest: [String: Any] = ["protocol_version": 3, "source": raw.source, "coordinate_frame": raw.coordinate_frame,
      "recording_id": id, "collection_session_id": (session["id"] ?? NSNull()), "collection_binding": binding,
      "state": raw.state == "interrupted" ? "interrupted" : "stopped", "integrity": raw.unknown_tail ? "verified_prefix" : "sealed",
      "consent_version": 3, "context": context, "started_at_utc": raw.started_at, "duration_ms": raw.duration_ms,
      "started_elapsed_ns": "0", "ended_elapsed_ns": String(UInt64(raw.duration_ms * 1_000_000)),
      "collection_started_elapsed_ns": (metadata["started_elapsed_ns"] ?? NSNull()), "sensor_origin_s": origin,
      "channels": channels, "measurement_layout": raw.measurement_layout, "timestamp_contract": raw.timestamp_contract,
      "chunks": chunks, "chunk_inventory_sha256": Self.hash(Data(try Self.json(chunks).utf8))]
    let json = try Self.json(manifest)
    try writeDocument(Data(json.utf8), at: cache, aad: cacheAAD)
    return try Self.json(["manifest_json": json, "manifest_sha256": Self.hash(Data(json.utf8))])
  }
}
