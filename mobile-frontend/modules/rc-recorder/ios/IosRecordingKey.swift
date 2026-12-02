import CryptoKit
import Foundation
import Security

enum IosRecordingKey {
  static func ownerHash(_ owner: String) throws -> String {
    guard !owner.isEmpty, owner.count <= 20, owner.utf8.allSatisfy({ $0 >= 48 && $0 <= 57 }) else { throw IosRecordingIssue.access }
    return SHA256.hash(data: Data(owner.utf8)).map { String(format: "%02x", $0) }.joined()
  }

  static func load(owner: String, existingFiles: Bool) throws -> SymmetricKey {
    let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: "com.jamjade.ios-recordings.v3", kSecAttrAccount as String: owner,
      kSecAttrSynchronizable as String: false]
    var result: CFTypeRef?
    let status = SecItemCopyMatching((query.merging([kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]) { _, new in new }) as CFDictionary, &result)
    if status == errSecSuccess, let data = result as? Data, data.count == 32 { return SymmetricKey(data: data) }
    guard status == errSecItemNotFound, !existingFiles else { throw IosRecordingIssue.access }
    let key = SymmetricKey(size: .bits256)
    let data = key.withUnsafeBytes { Data($0) }
    let insert = query.merging([kSecValueData as String: data,
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { _, new in new }
    guard SecItemAdd(insert as CFDictionary, nil) == errSecSuccess else { throw IosRecordingIssue.access }
    return key
  }
}
