import CryptoKit
import Foundation

struct IosMotionBatch: Codable {
  struct Payload: Codable {
    var version = "rc-demo-inference-v1"
    let client_batch_id: String
    let windows: [IosDriveWindow]
  }
  let session_id: String
  let payload: Payload
}
struct IosMotionQueue: Codable {
  struct Binding: Codable { let booking: String; let client: String; var closing: Bool }
  struct Reservation: Codable { let booking: String; let client: String }
  var version = 1
  var sessions = [String: Binding]()
  var batches = [IosMotionBatch]()
  var startIDs = [String: String]()
  var reservation: Reservation?

  mutating func acknowledge(session: String, batch: String) {
    batches.removeAll { $0.session_id == session && $0.payload.client_batch_id == batch }
  }
  mutating func discard(session: String) {
    batches.removeAll { $0.session_id == session }; sessions.removeValue(forKey: session)
  }
  mutating func complete(session: String) throws {
    guard !batches.contains(where: { $0.session_id == session }) else { throw IosSharedMotionIssue.storage }
    sessions.removeValue(forKey: session)
  }
}

// Encrypted feature windows only. URLs, bearer tokens and sensor originals are
// absent. A restored queue can finish transfer but never restarts sensors.
final class IosMotionQueueStore {
  private let root: URL
  private let key: SymmetricKey
  private let aad: String
  private let url: URL
  init(root: URL, owner: String, key: SymmetricKey) throws {
    self.root = root; self.key = key; aad = "jamjade/rental-motion-v1/\(owner)/queue"
    url = root.appendingPathComponent("features.enc")
    try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    try IosRecordingFrames.protect(root, directory: true)
  }
  func load() throws -> IosMotionQueue {
    guard FileManager.default.fileExists(atPath: url.path) else { return IosMotionQueue() }
    var data = Data()
    let scan = try IosRecordingFrames.scan(url, key: key, aad: aad) {
      guard data.count + $0.count <= 20 * 1024 * 1024 else { throw IosSharedMotionIssue.storage }
      data.append($0)
    }
    guard !scan.truncated, scan.frames > 0 else { throw IosSharedMotionIssue.storage }
    let value = try JSONDecoder().decode(IosMotionQueue.self, from: data)
    guard value.version == 1, value.batches.count <= 100, value.sessions.count <= 100, value.startIDs.count <= 100 else { throw IosSharedMotionIssue.storage }
    return value
  }
  func save(_ value: IosMotionQueue) throws {
    guard value.batches.count <= 100, value.sessions.count <= 100, value.startIDs.count <= 100 else { throw IosSharedMotionIssue.storage }
    let free = (try FileManager.default.attributesOfFileSystem(forPath: root.path)[.systemFreeSize] as? NSNumber)?.int64Value ?? 0
    guard free > 64 * 1024 * 1024 else { throw IosSharedMotionIssue.storage }
    let data = try JSONEncoder().encode(value)
    guard data.count <= 20 * 1024 * 1024 else { throw IosSharedMotionIssue.storage }
    var encrypted = IosRecordingFrames.magic
    var offset = 0, index = 0
    while offset < data.count {
      let end = min(offset + 32_768, data.count)
      encrypted.append(try IosRecordingFrames.frame(data.subdata(in: offset..<end), key: key, aad: aad, index: index))
      offset = end; index += 1
    }
    try encrypted.write(to: url, options: .atomic)
    try IosRecordingFrames.protect(url)
    let file = try FileHandle(forWritingTo: url)
    defer { try? file.close() }
    try file.synchronize()
  }
}

struct IosMotionDestination: Decodable {
  let owner_id: String
  let booking_code: String
  let session_id: String
  let api_url: String
  let token: String
  var model_sha256: String?
  var purpose: String?
  var reference: IosDriveReference?

  func url(closing: Bool = false) throws -> URL {
    guard let url = URL(string: api_url), let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
      components.scheme == "https", components.host?.isEmpty == false,
      components.user == nil, components.password == nil, components.query == nil, components.fragment == nil,
      UUID(uuidString: session_id) != nil, !booking_code.isEmpty, booking_code.count <= 100,
      booking_code.utf8.allSatisfy({ (48...57).contains($0) || (65...90).contains($0) || (97...122).contains($0) || $0 == 45 || $0 == 95 }),
      (purpose == "research" ? components.path.hasSuffix("/mobile/rc-research/drive-monitoring/sessions/\(session_id)/batches") : components.path.hasSuffix("/mobile/bookings/\(booking_code)/motion-monitoring/sessions/\(session_id)/batches")),
      !token.isEmpty, token.count <= 8192,
      token.unicodeScalars.allSatisfy({ (33...126).contains($0.value) }) else { throw IosSharedMotionIssue.destination }
    if let model_sha256 { guard model_sha256.count == 64, model_sha256.allSatisfy({ "0123456789abcdef".contains($0) }) else { throw IosSharedMotionIssue.destination } }
    if !closing { return url }
    return url.deletingLastPathComponent().appendingPathComponent("stop")
  }
}
