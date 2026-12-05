import CryptoKit
import Foundation

enum IosRecordingFrames {
  static let magic = Data("JJIOS3\n".utf8)
  static let maximum = 65_536
  struct Scan { let frames: Int; let bytes: Int; let truncated: Bool }

  static func frame(_ plaintext: Data, key: SymmetricKey, aad: String, index: Int) throws -> Data {
    guard !plaintext.isEmpty, plaintext.count <= maximum else { throw IosRecordingIssue.invalid }
    let box = try AES.GCM.seal(plaintext, using: key, authenticating: Data("\(aad)/\(index)".utf8))
    guard let combined = box.combined else { throw IosRecordingIssue.invalid }
    let size = UInt32(combined.count)
    return Data([UInt8((size >> 24) & 255), UInt8((size >> 16) & 255), UInt8((size >> 8) & 255), UInt8(size & 255)]) + combined
  }

  static func append(_ plaintext: Data, to url: URL, key: SymmetricKey, aad: String, index: Int) throws {
    let exists = FileManager.default.fileExists(atPath: url.path)
    guard exists == (index > 0) else { throw IosRecordingIssue.invalid }
    if !exists {
      guard FileManager.default.createFile(atPath: url.path, contents: magic) else { throw IosRecordingIssue.storage }
      try protect(url)
    }
    let handle = try FileHandle(forWritingTo: url)
    defer { try? handle.close() }
    try handle.seekToEnd()
    try handle.write(contentsOf: frame(plaintext, key: key, aad: aad, index: index))
    try handle.synchronize()
  }

  static func scan(_ url: URL, key: SymmetricKey, aad: String, consume: (Data) throws -> Void) throws -> Scan {
    let handle = try FileHandle(forReadingFrom: url)
    defer { try? handle.close() }
    guard let header = try handle.read(upToCount: magic.count), header.count == magic.count else {
      return Scan(frames: 0, bytes: 0, truncated: true)
    }
    guard header == magic else { throw IosRecordingIssue.invalid }
    var frames = 0, bytes = 0
    while let size = try handle.read(upToCount: 4), !size.isEmpty {
      if size.count < 4 { return Scan(frames: frames, bytes: bytes, truncated: true) }
      let length = size.reduce(0) { ($0 << 8) | Int($1) }
      guard length >= 29, length <= maximum + 28 else { throw IosRecordingIssue.invalid }
      guard let encrypted = try handle.read(upToCount: length), encrypted.count == length else {
        return Scan(frames: frames, bytes: bytes, truncated: true)
      }
      let plaintext = try AES.GCM.open(AES.GCM.SealedBox(combined: encrypted), using: key,
        authenticating: Data("\(aad)/\(frames)".utf8))
      try consume(plaintext)
      frames += 1; bytes += plaintext.count
    }
    return Scan(frames: frames, bytes: bytes, truncated: false)
  }

  // Read one authenticated frame without decrypting an entire recording for each
  // upload chunk. Length headers are bounded; AAD still binds the selected index.
  static func readFrame(_ url: URL, key: SymmetricKey, aad: String, index: Int) throws -> Data {
    guard index >= 0, index < 10000 else { throw IosRecordingIssue.invalid }
    let handle = try FileHandle(forReadingFrom: url)
    defer { try? handle.close() }
    guard try handle.read(upToCount: magic.count) == magic else { throw IosRecordingIssue.invalid }
    let fileSize = try handle.seekToEnd()
    try handle.seek(toOffset: UInt64(magic.count))
    for current in 0...index {
      guard let header = try handle.read(upToCount: 4), header.count == 4 else { throw IosRecordingIssue.invalid }
      let size = header.reduce(0) { ($0 << 8) | Int($1) }
      let offset = try handle.offset()
      guard size >= 29, size <= maximum + 28, offset + UInt64(size) <= fileSize else { throw IosRecordingIssue.invalid }
      if current == index {
        guard let bytes = try handle.read(upToCount: size), bytes.count == size else { throw IosRecordingIssue.invalid }
        return try AES.GCM.open(AES.GCM.SealedBox(combined: bytes), using: key, authenticating: Data("\(aad)/\(index)".utf8))
      }
      try handle.seek(toOffset: offset + UInt64(size))
    }
    throw IosRecordingIssue.invalid
  }

  static func protect(_ url: URL, directory: Bool = false) throws {
    var attributes: [FileAttributeKey: Any] = [.posixPermissions: directory ? 0o700 : 0o600]
    #if os(iOS)
    attributes[.protectionKey] = FileProtectionType.completeUntilFirstUserAuthentication
    #endif
    try FileManager.default.setAttributes(attributes, ofItemAtPath: url.path)
    var value = url
    var flags = URLResourceValues(); flags.isExcludedFromBackup = true
    try value.setResourceValues(flags)
  }
}
