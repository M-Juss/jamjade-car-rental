import CryptoKit
import Foundation

private func fails(_ action: () throws -> Void) {
  do { try action(); preconditionFailure("Expected failure") } catch {}
}

func runIosRecordingTests() throws {
  var preflight = IosResearchPreflight(mount: UUID().uuidString.lowercased(), clock: UUID().uuidString.lowercased(),
    consentedAt: "2026-12-05T00:00:00Z", consentNs: 1_000_000_000)
  for index in 1...252 {
    let now = 1_000_000_000 + UInt64(index) * 20_000_000
    preflight.receive("accelerometer", timestamp: Double(index) * 0.02, values: [0, 0, -1], now: now)
    preflight.receive("gyroscope", timestamp: Double(index) * 0.02, values: [0, 0, 0], now: now + 1000)
  }
  precondition(preflight.evidence?["result"] as? String == "inconclusive")
  precondition(preflight.acceleration.count >= 250 && preflight.rotation.count >= 250)
  close(preflight.acceleration.mean[2], 9.80665)
  var moving = IosResearchPreflight(mount: UUID().uuidString.lowercased(), clock: UUID().uuidString.lowercased(),
    consentedAt: "2026-12-05T00:00:00Z", consentNs: 1_000_000_000)
  moving.receive("gyroscope", timestamp: 1, values: [1, 0, 0], now: 1_020_000_000)
  precondition(moving.evidence == nil && moving.moving)
  print("iOS preflight: five-second stable delivery, SI summaries, provisional outcome and movement reset passed.")
  precondition(preflight.evidence?["consent_version"] as? String == "rc-preflight-v1")
  precondition(preflight.evidence?["phone_top_forward"] as? Bool == true)
  var motorcycle = IosResearchPreflight(mount: UUID().uuidString.lowercased(), clock: UUID().uuidString.lowercased(),
    consentedAt: "2026-12-14T00:00:00Z", consentNs: 1_000_000_000, preset: "motorcycle_portrait_v1")
  for index in 1...252 {
    let now = 1_000_000_000 + UInt64(index) * 20_000_000
    motorcycle.receive("accelerometer", timestamp: Double(index) * 0.02, values: [0.4, 0.8, -0.4472135955], now: now)
    motorcycle.receive("gyroscope", timestamp: Double(index) * 0.02, values: [0, 0, 0], now: now + 1000)
  }
  precondition(motorcycle.evidence?["consent_version"] as? String == "motorcycle-preflight-v1")
  precondition(motorcycle.evidence?["portrait_mount_confirmed"] as? Bool == true)
  precondition(motorcycle.evidence?["vehicle_still"] as? Bool == true)
  precondition(motorcycle.evidence?["phone_top_forward"] == nil && motorcycle.evidence?["rc_still"] == nil)
  precondition(motorcycle.evidence?["result"] as? String == "inconclusive")
  close(motorcycle.acceleration.mean[0], -0.4 * 9.80665)
  print("Motorcycle preflight: distinct consent/mount declarations, unchanged timing/SI summary and provisional alignment passed.")
  let checked = motorcycle.evidence!
  let sessionId = UUID().uuidString.lowercased()
  let mountId = checked["mount_version_id"] as! String
  var supplied = checked
  // Simulate a JS-normalized/edited decimal: staged measurements must stay native.
  supplied["measurements"] = ["accelerometer": ["mean": [99.0, 99.0, 99.0]]]
  let input: [String: Any] = ["context": ["consent": true, "gps_consent": true, "preset_id": "motorcycle_portrait_v1"],
    "collection": ["preflight": supplied, "session": ["id": sessionId, "preset_id": "motorcycle_portrait_v1"],
      "mount": ["id": mountId, "research_session_id": sessionId, "preset_id": "motorcycle_portrait_v1"]]]
  let staged = try IosRecordingStore.bindCollection(input, checked: checked, preset: "motorcycle_portrait_v1")
  let sealedCheck = (staged["collection"] as! [String: Any])["preflight"] as! [String: Any]
  let sealedJson = try IosRecordingStore.json(sealedCheck), originalJson = try IosRecordingStore.json(checked)
  precondition(sealedJson == originalJson)
  var changed = input, bindingCollection = input["collection"] as! [String: Any]
  supplied["id"] = UUID().uuidString.lowercased(); bindingCollection["preflight"] = supplied; changed["collection"] = bindingCollection
  fails { _ = try IosRecordingStore.bindCollection(changed, checked: checked, preset: "motorcycle_portrait_v1") }
  fails { _ = try IosRecordingStore.bindCollection(input, checked: checked, preset: "mn82s_roof_v1") }
  bindingCollection = input["collection"] as! [String: Any]
  bindingCollection["mount"] = ["id": UUID().uuidString.lowercased(), "research_session_id": sessionId, "preset_id": "motorcycle_portrait_v1"]
  changed["collection"] = bindingCollection
  fails { _ = try IosRecordingStore.bindCollection(changed, checked: checked, preset: "motorcycle_portrait_v1") }
  print("Collection start: native evidence retained across JS decimal formatting; stale IDs, mounts and profiles rejected.")
  let root = FileManager.default.temporaryDirectory.appendingPathComponent("jamjade-recording-tests-" + UUID().uuidString)
  try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
  defer { try? FileManager.default.removeItem(at: root) }
  let key = SymmetricKey(data: Data(repeating: 7, count: 32))
  let file = root.appendingPathComponent("frames.enc")
  let first = Data("synthetic-one\n".utf8), second = Data("synthetic-two\n".utf8)
  try IosRecordingFrames.append(first, to: file, key: key, aad: "owner/record/accelerometer", index: 0)
  try IosRecordingFrames.append(second, to: file, key: key, aad: "owner/record/accelerometer", index: 1)
  var rows = [Data]()
  let scan = try IosRecordingFrames.scan(file, key: key, aad: "owner/record/accelerometer") { rows.append($0) }
  precondition(scan.frames == 2 && !scan.truncated && rows == [first, second])
  let selectedFrame = try IosRecordingFrames.readFrame(file, key: key, aad: "owner/record/accelerometer", index: 1)
  precondition(selectedFrame == second)
  fails { _ = try IosRecordingFrames.readFrame(file, key: key, aad: "owner/other-record/accelerometer", index: 1) }
  fails { _ = try IosRecordingFrames.readFrame(file, key: key, aad: "owner/record/accelerometer", index: 2) }
  fails { _ = try IosRecordingFrames.scan(file, key: key, aad: "other-owner/record/accelerometer") { _ in } }
  fails { _ = try IosRecordingFrames.scan(file, key: key, aad: "owner/other-record/accelerometer") { _ in } }
  fails { _ = try IosRecordingFrames.frame(Data(repeating: 1, count: 65_537), key: key, aad: "owner", index: 0) }
  var tampered = try Data(contentsOf: file)
  tampered[tampered.count - 1] ^= 1
  let bad = root.appendingPathComponent("bad.enc"); try tampered.write(to: bad)
  fails { _ = try IosRecordingFrames.scan(bad, key: key, aad: "owner/record/accelerometer") { _ in } }
  let partial = try IosRecordingFrames.frame(Data("tail\n".utf8), key: key, aad: "owner/record/accelerometer", index: 2)
  let handle = try FileHandle(forWritingTo: file)
  try handle.seekToEnd(); try handle.write(contentsOf: partial.prefix(15)); try handle.close()
  var recovered = [Data]()
  let truncated = try IosRecordingFrames.scan(file, key: key, aad: "owner/record/accelerometer") { recovered.append($0) }
  precondition(truncated.truncated && truncated.frames == 2 && recovered == [first, second])
  print("iOS encrypted frames: round trip, owner/record binding, tampering, allocation bound and authenticated-prefix recovery passed.")

  var ledger = IosRecordingLedger()
  let values = [0.01, 0.02, -1.0]
  _ = ledger.receive(channel: "accelerometer", timestamp: 1, receipt: 20_000_000, values: values, background: false)
  _ = ledger.receive(channel: "accelerometer", timestamp: 1.02, receipt: 40_000_000, values: values, background: false)
  let duplicate = ledger.receive(channel: "accelerometer", timestamp: 1.02, receipt: 60_000_000, values: values, background: true).0!
  precondition(duplicate.flags.contains("duplicate_timestamp") && duplicate.values == values)
  let backwards = ledger.receive(channel: "accelerometer", timestamp: 1.01, receipt: 80_000_000, values: values, background: true).0!
  precondition(backwards.flags.contains("backward_timestamp") && backwards.sensor_timestamp_s == 1.01)
  _ = ledger.receive(channel: "accelerometer", timestamp: 2, receipt: 90_000_000, values: values, background: true)
  let interrupted = ledger.receive(channel: "accelerometer", timestamp: 2.02, receipt: 1_760_000_000, values: values, background: true)
  precondition(interrupted.0!.flags.contains("receipt_gap") && interrupted.1!.from_elapsed_ns == "90000000")
  precondition(ledger.receive(channel: "accelerometer", timestamp: .nan, receipt: 1_780_000_000, values: values, background: true).0 == nil)
  _ = ledger.finish(receipt: 2_100_000_000, channel: "accelerometer")
  precondition(ledger.summary.count == 6 && ledger.summary.invalid_count == 1)
  precondition(ledger.summary.duplicate_count == 1 && ledger.summary.backward_count == 1 && ledger.summary.gaps == 3)
  close(ledger.summary.max_gap_ms, 1670)
  print("iOS original rows: finite anomaly preservation, invalid rejection, independent-clock gap markers and segment breaks passed.")

  let owner = try IosRecordingKey.ownerHash("123")
  fails { _ = try IosRecordingKey.ownerHash("../123") }
  let store = try IosRecordingStore(root: root.appendingPathComponent("owner"), owner: owner, key: key)
  let writer = try IosRecordingWriter(store: store, date: "2026-12-02T12:00:00Z")
  for number in 1...40 {
    for channel in IosRecordingProtocol.channels {
      try writer.receive(channel: channel, timestamp: 100 + Double(number) * 0.02,
        receipt: UInt64(number) * 20_000_000,
        values: Array(repeating: 0.01, count: IosRecordingProtocol.widths[channel]!), background: number > 10)
    }
  }
  try writer.finish(reason: "user_stopped", receipt: 820_000_000, date: "2026-12-02T12:00:01Z")
  let id = writer.manifest.id
  let verified = try store.verify(id, recover: false)
  precondition(verified.integrity == "verified" && verified.state == "stopped")
  precondition(verified.channels["accelerometer"]!.count == 40)
  precondition(verified.channels["accelerometer"]!.background_count == 30)
  precondition(verified.calibration_accepted == false && verified.protocol_version == 3)
  // Shared collection metadata is encrypted; transfer inventory binds exact raw frames.
  let sid = UUID().uuidString.lowercased(), mid = UUID().uuidString.lowercased()
  let check: [String: Any] = ["id": UUID().uuidString.lowercased(), "clock_context_id": UUID().uuidString.lowercased()]
  let context: [String: Any] = ["name": "Synthetic reference", "surface": "Tiles", "slope": "level", "recording_kind": "forward_reference", "mount_method": "Adjustable screw", "consent": true, "gps_consent": true]
  let collection: [String: Any] = ["session": ["id": sid], "mount": ["id": mid], "preflight": check,
    "protocol_code": "FR", "catalog_version": "rc-exercises-v6", "protocol_sha256": String(repeating: "a", count: 64)]
  try store.saveMetadata(id, value: ["context": context, "collection": collection, "started_elapsed_ns": "123456789"])
  try store.saveLibrary("{\"synthetic\":true}")
  let library = try store.readLibrary()
  precondition(library == "{\"synthetic\":true}")
  let exported = try JSONSerialization.jsonObject(with: Data(store.exportManifest(id).utf8)) as! [String: Any]
  let json = exported["manifest_json"] as! String
  let transport = try JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]
  precondition(transport["protocol_version"] as? Int == 3 && transport["source"] as? String == "ios_core_motion_v3")
  precondition(transport["sensor_origin_s"] as? Double == 100.02)
  precondition(exported["manifest_sha256"] as? String == IosRecordingStore.hash(Data(json.utf8)))
  let chunks = transport["chunks"] as! [[String: Any]]
  precondition(chunks.contains { $0["channel"] as? String == "events" })
  for chunk in chunks {
    let payload = try store.exportChunk(id, channel: chunk["channel"] as! String, index: chunk["chunk_index"] as! Int)
    precondition(chunk["sha256"] as? String == IosRecordingStore.hash(Data(payload.utf8)))
    precondition(chunk["logical_bytes"] as? Int == payload.utf8.count)
  }
  if let fixture = ProcessInfo.processInfo.environment["JAMJADE_IOS_RESEARCH_FIXTURE"] {
    let payloads = try chunks.map { chunk -> [String: Any] in
      let channel = chunk["channel"] as! String, index = chunk["chunk_index"] as! Int
      return ["channel": channel, "chunk_index": index, "payload": try store.exportChunk(id, channel: channel, index: index)]
    }
    try JSONSerialization.data(withJSONObject: ["manifest_json": json, "chunks": payloads]).write(to: URL(fileURLWithPath: fixture))
  }
  var revised = try store.metadata(id); revised["observations"] = [["revision": 1]]
  try store.saveMetadata(id, value: revised)
  let cached = try JSONSerialization.jsonObject(with: Data(store.exportManifest(id).utf8)) as! [String: Any]
  precondition(cached["manifest_json"] as? String == json)
  fails { _ = try IosRecordingStore(root: store.root, owner: "other-owner", key: key).readLibrary() }
  print("iOS research transfer: encrypted metadata, original source/clock preservation, exact chunk hashes, journals and stable retry identity passed.")

  fails { try store.remove("../owner") }
  let otherOwner = try IosRecordingStore(root: store.root, owner: "other-owner", key: key)
  fails { _ = try otherOwner.read(id) }
  let storedFile = try store.directory(id).appendingPathComponent("accelerometer.enc")
  var encrypted = try Data(contentsOf: storedFile); encrypted[encrypted.count - 1] ^= 1
  try encrypted.write(to: storedFile)
  fails { _ = try store.verify(id, recover: false) }
  precondition(FileManager.default.fileExists(atPath: storedFile.path))
  print("iOS sealed recordings: authenticated inventory/hash verification, source separation, owner isolation and non-destructive failure passed.")

  let pending = try IosRecordingWriter(store: store, date: "2026-12-02T12:00:02Z")
  for number in 1...2 {
    for channel in IosRecordingProtocol.channels {
      try pending.receive(channel: channel, timestamp: 200 + Double(number) * 0.02, receipt: UInt64(number) * 20_000_000,
        values: Array(repeating: 0, count: IosRecordingProtocol.widths[channel]!), background: true)
    }
    try pending.checkpoint(receipt: UInt64(number) * 20_000_000)
  }
  let pendingId = pending.manifest.id
  let pendingFile = try store.directory(pendingId).appendingPathComponent("gyroscope.enc")
  let incomplete = try IosRecordingFrames.frame(Data("uncommitted\n".utf8), key: key,
    aad: store.aad(pendingId, "gyroscope"), index: 2)
  let pendingHandle = try FileHandle(forWritingTo: pendingFile)
  try pendingHandle.seekToEnd(); try pendingHandle.write(contentsOf: incomplete.prefix(15)); try pendingHandle.close()
  let restarted = try IosRecordingStore(root: store.root, owner: owner, key: key)
  let restored = try restarted.verify(pendingId, recover: true)
  precondition(restored.state == "interrupted" && restored.integrity == "recovered" && restored.unknown_tail && restored.ended_at == nil)
  precondition(restored.duration_ms == 40 && restored.channels["gyroscope"]!.count == 2)
  let next = try IosRecordingWriter(store: restarted, date: "2026-12-02T12:00:03Z")
  precondition(next.manifest.id != pendingId)
  let countBeforeDelete = try restarted.ids().count
  precondition(countBeforeDelete == 3)
  try restarted.remove(next.manifest.id)
  let countAfterDelete = try restarted.ids().count
  precondition(countAfterDelete == 2)
  print("iOS recovery: authenticated complete frames only, unknown tail/end, new-session identity and explicit deletion passed.")

  try IosMotionRuntime.acquire("diagnostic")
  fails { try IosMotionRuntime.acquire("recording") }
  IosMotionRuntime.release("recording")
  fails { try IosMotionRuntime.acquire("recording") }
  IosMotionRuntime.release("diagnostic")
  try IosMotionRuntime.acquire("recording")
  IosMotionRuntime.release("recording")
  print("iOS motion ownership: native mutual exclusion and stale-owner release protection passed.")
}
