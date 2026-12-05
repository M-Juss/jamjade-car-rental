import CryptoKit
import Foundation

func runMotionQueueTests() throws {
  func check(_ condition: Bool) { precondition(condition) }
  let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
  defer { try? FileManager.default.removeItem(at: root) }
  let key = SymmetricKey(size: .bits256)
  let store = try IosMotionQueueStore(root: root, owner: "synthetic-owner", key: key)
  let session = UUID().uuidString.lowercased()
  let window = IosDriveWindow(id: "w-0-400", start_ms: 0, end_ms: 400, features: [Double](repeating: 0, count: 35),
    braking_evidence: .init(peak_ms: 0, vertical_peak: 0, pitch_rate_peak: 0))
  let batch = IosMotionBatch(session_id: session, payload: .init(client_batch_id: UUID().uuidString, windows: [window]))
  var queue = IosMotionQueue()
  queue.sessions[session] = .init(booking: "BK-TEST", client: "stable-start", closing: true)
  queue.batches = [batch]; queue.startIDs["BK-OTHER"] = "other-start"
  try store.save(queue)
  let restored = try store.load()
  check(restored.sessions[session]?.closing == true && restored.batches.count == 1)
  check(restored.startIDs["BK-OTHER"] == "other-start")
  do { try queue.complete(session: session); preconditionFailure("Cannot close unacknowledged windows") } catch {}
  queue.acknowledge(session: "other-session", batch: batch.payload.client_batch_id)
  check(queue.batches.count == 1)
  queue.acknowledge(session: session, batch: batch.payload.client_batch_id)
  try queue.complete(session: session); try store.save(queue)
  check(try store.load().sessions.isEmpty)
  let bytes = try Data(contentsOf: root.appendingPathComponent("features.enc"))
  check(bytes.range(of: Data("BK-OTHER".utf8)) == nil)
  do {
    _ = try IosMotionQueueStore(root: root, owner: "wrong-owner", key: key).load()
    preconditionFailure("Wrong owner must not authenticate")
  } catch {}
  try bytes.dropLast().write(to: root.appendingPathComponent("features.enc"))
  do { _ = try store.load(); preconditionFailure("Partial atomic queue must fail closed") } catch {}

  let input: [String: Any] = ["owner_id": "7", "booking_code": "BK-TEST", "session_id": session,
    "api_url": "https://backend.example.test/api/mobile/bookings/BK-TEST/motion-monitoring/sessions/\(session)/batches", "token": "synthetic-token"]
  func destination(_ changes: [String: Any] = [:]) throws -> IosMotionDestination {
    try JSONDecoder().decode(IosMotionDestination.self, from: JSONSerialization.data(withJSONObject: input.merging(changes) { _, rhs in rhs }))
  }
  check(try destination().url(closing: true).lastPathComponent == "stop")
  for (caseIndex, changes) in [["api_url": "http://backend.example.test"], ["api_url": input["api_url"] as! String + "?token=test"],
                  ["session_id": "other"], ["booking_code": "../other"], ["token": "x\r\ny"]].enumerated() {
    do { _ = try destination(changes).url(); preconditionFailure("Unsafe destination case \(caseIndex) accepted") } catch {}
  }
  let result: [String: Any] = ["version": "rc-demo-inference-v1",
    "model_sha256": "4812bc8090d396b414db06ed9e6373b078ba610d43e4adf5e7fbf54133c14d18", "predictions": [["id": window.id]]]
  func response(_ value: [String: Any]) throws -> Data { try JSONSerialization.data(withJSONObject: ["success": true, "data": value]) }
  check(IosMotionAcknowledgment.accepts(data: try response(result), status: 200, batch: batch, session: session))
  let trainedHash = String(repeating: "a", count: 64)
  let trainedResult = result.merging(["model_sha256": trainedHash]) { _, rhs in rhs }
  check(IosMotionAcknowledgment.accepts(data: try response(trainedResult), status: 200, batch: batch, session: session, expectedModel: trainedHash))
  check(!IosMotionAcknowledgment.accepts(data: try response(result), status: 200, batch: batch, session: session, expectedModel: trainedHash))
  for change in [["model_sha256": "different-model"], ["predictions": [["id": "other-window"]]], ["predictions": []]] as [[String: Any]] {
    check(!IosMotionAcknowledgment.accepts(data: try response(result.merging(change) { _, rhs in rhs }), status: 200, batch: batch, session: session))
  }
  check(!IosMotionAcknowledgment.accepts(data: try response(result), status: 401, batch: batch, session: session))
  check(IosMotionAcknowledgment.accepts(data: try response(["id": session, "status": "stopped"]), status: 200, batch: nil, session: session))
  check(!IosMotionAcknowledgment.accepts(data: try response(["id": "other", "status": "stopped"]), status: 200, batch: nil, session: session))
  print("Encrypted feature queue: owner binding, atomic corruption, exact acknowledgments, pinned model and secure destinations passed.")
}
