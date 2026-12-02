import CoreMotion
import ExpoModulesCore
import Foundation
import UIKit

private struct IosRecorderStatus: Encodable {
  let version = 1
  let source = IosRecordingProtocol.source
  let running: Bool
  let active: IosSavedRecording?
  let records: [IosSavedRecording]
  let error: String?
}

// Deliberately separate from JamJadeRcRecorder and rental/calibration capability.
public final class IosResearchRecorderModule: Module {
  private let motion = CMMotionManager()
  private let queue = DispatchQueue(label: "com.jamjade.ios-research-recording")
  private let callbacks = OperationQueue()
  private var gps: GpsMotionCheck?
  private var store: IosRecordingStore?
  private var writer: IosRecordingWriter?
  private var leaseUntil = 0.0
  private var startedTicks: UInt64 = 0
  private var generation = 0
  private var background = false
  private var timer: DispatchSourceTimer?
  private var lastReceipt = [String: UInt64]()
  private var lastError: String?

  public func definition() -> ModuleDefinition {
    Name("JamJadeIosResearchRecorder")
    OnCreate {
      self.callbacks.maxConcurrentOperationCount = 1
      self.callbacks.underlyingQueue = self.queue
    }
    AsyncFunction("unlock") { (owner: String, seconds: Int, promise: Promise) in
      guard UIApplication.shared.applicationState == .active else { promise.reject(IosRecordingIssue.access); return }
      self.perform(promise) {
        guard seconds > 0, seconds <= 28800 else { throw IosRecordingIssue.access }
        let hash = try IosRecordingKey.ownerHash(owner)
        if self.store?.owner != hash {
          self.lock()
          let support = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
          let root = support.appendingPathComponent("jamjade-ios-recordings-v3", isDirectory: true).appendingPathComponent(hash, isDirectory: true)
          let existing = (try? FileManager.default.contentsOfDirectory(atPath: root.path).isEmpty) == false
          let key = try IosRecordingKey.load(owner: hash, existingFiles: existing)
          self.store = try IosRecordingStore(root: root, owner: hash, key: key)
        }
        self.leaseUntil = MotionCheckClock.now() + Double(seconds)
        return try self.snapshot()
      }
    }.runOnQueue(.main)
    AsyncFunction("start") { (consent: Bool, gpsConsent: Bool, promise: Promise) in
      guard consent, gpsConsent, UIApplication.shared.applicationState == .active,
        CMPedometer.authorizationStatus() == .authorized else {
        promise.reject(IosRecordingIssue.unavailable); return
      }
      if self.gps == nil {
        self.gps = GpsMotionCheck(fix: { _, _, _ in }, failure: { [weak self] id in
          guard let self else { return }
          self.queue.async { if id == self.generation { self.finish("location_error") } }
        })
      }
      do { try self.gps?.prepare() } catch { promise.reject(error); return }
      self.queue.async {
        do {
          try self.begin()
          let current = self.generation
          DispatchQueue.main.async {
            let running = self.queue.sync { self.writer != nil && self.generation == current }
            guard running, UIApplication.shared.applicationState == .active else {
              self.queue.async { self.finish("start_cancelled"); promise.reject(IosRecordingIssue.access) }
              return
            }
            self.gps?.start(generation: current)
            self.perform(promise) { try self.snapshot() }
          }
        } catch { promise.reject(error) }
      }
    }.runOnQueue(.main)
    AsyncFunction("status") { () -> String in
      try self.requireAccess()
      return try self.snapshot()
    }.runOnQueue(queue)
    AsyncFunction("stop") { (id: String) -> String in
      if self.writer?.manifest.id == id { self.finish("user_stopped") }
      try self.requireAccess()
      return try self.snapshot()
    }.runOnQueue(queue)
    AsyncFunction("verify") { (id: String) -> String in
      try self.requireAccess()
      guard self.writer == nil, let store = self.store else { throw IosRecordingIssue.busy }
      _ = try store.verify(id, recover: true)
      return try self.snapshot()
    }.runOnQueue(queue)
    AsyncFunction("delete") { (id: String) -> String in
      try self.requireAccess()
      guard self.writer == nil, let store = self.store else { throw IosRecordingIssue.busy }
      try store.remove(id)
      return try self.snapshot()
    }.runOnQueue(queue)
    AsyncFunction("lock") { self.lock() }.runOnQueue(queue)
    OnAppEntersBackground { self.queue.async { self.lifecycle(background: true) } }
    OnAppBecomesActive { self.queue.async { self.lifecycle(background: false); self.health() } }
    OnDestroy { self.queue.async { self.lock(reason: "runtime_destroyed") } }
  }

  private func perform(_ promise: Promise, _ action: @escaping () throws -> String) {
    queue.async { do { promise.resolve(try action()) } catch { promise.reject(error) } }
  }
  private func requireAccess() throws {
    guard store != nil, MotionCheckClock.now() < leaseUntil else {
      finish("access_expired"); throw IosRecordingIssue.access
    }
  }
  private func begin() throws {
    try requireAccess()
    guard writer == nil, let store else { throw IosRecordingIssue.busy }
    guard motion.isAccelerometerAvailable, motion.isGyroAvailable, motion.isDeviceMotionAvailable,
      CMMotionManager.availableAttitudeReferenceFrames().contains(.xArbitraryZVertical) else { throw IosRecordingIssue.unavailable }
    try IosMotionRuntime.acquire("recording")
    do { writer = try IosRecordingWriter(store: store, date: Self.date()) }
    catch { IosMotionRuntime.release("recording"); throw error }
    generation += 1
    let current = generation
    startedTicks = MotionCheckClock.ticks()
    background = false; lastReceipt = [:]; lastError = nil
    motion.accelerometerUpdateInterval = 0.02
    motion.gyroUpdateInterval = 0.02
    motion.deviceMotionUpdateInterval = 0.02
    motion.startAccelerometerUpdates(to: callbacks) { [weak self] value, error in
      self?.receive("accelerometer", generation: current, timestamp: value?.timestamp, values: value.map { [$0.acceleration.x, $0.acceleration.y, $0.acceleration.z] }, error: error)
    }
    motion.startGyroUpdates(to: callbacks) { [weak self] value, error in
      self?.receive("gyroscope", generation: current, timestamp: value?.timestamp, values: value.map { [$0.rotationRate.x, $0.rotationRate.y, $0.rotationRate.z] }, error: error)
    }
    motion.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: callbacks) { [weak self] value, error in
      let values = value.map { [$0.gravity.x, $0.gravity.y, $0.gravity.z,
        $0.userAcceleration.x, $0.userAcceleration.y, $0.userAcceleration.z,
        $0.rotationRate.x, $0.rotationRate.y, $0.rotationRate.z,
        $0.attitude.quaternion.x, $0.attitude.quaternion.y, $0.attitude.quaternion.z, $0.attitude.quaternion.w] }
      self?.receive("device_motion", generation: current, timestamp: value?.timestamp, values: values, error: error)
    }
    let timer = DispatchSource.makeTimerSource(queue: queue)
    timer.schedule(deadline: .now() + 1, repeating: 1)
    timer.setEventHandler { [weak self] in self?.health() }
    self.timer = timer; timer.resume()
  }
  private func elapsed() -> UInt64 { min(600_000_000_000, MotionCheckClock.nanoseconds(since: startedTicks)) }
  private func receive(_ channel: String, generation current: Int, timestamp: Double?, values: [Double]?, error: Error?) {
    guard current == generation, let writer else { return }
    if callbacks.operationCount > 256 { finish("callback_backlog"); return }
    let receipt = elapsed()
    if receipt >= 600_000_000_000 { finish("completed"); return }
    if MotionCheckClock.now() >= leaseUntil { finish("access_expired"); return }
    if error != nil { finish("sensor_error"); return }
    do {
      try writer.receive(channel: channel, timestamp: timestamp ?? .nan, receipt: receipt, values: values ?? [], background: background)
      lastReceipt[channel] = receipt
    } catch { failStorage() }
  }
  private func health() {
    guard let writer else { return }
    let receipt = elapsed()
    if receipt >= 600_000_000_000 { finish("completed"); return }
    if MotionCheckClock.now() >= leaseUntil { finish("access_expired"); return }
    if IosRecordingProtocol.channels.contains(where: { channel in
      if let last = lastReceipt[channel] { return receipt > last && receipt - last > 5_000_000_000 }
      return receipt > 3_000_000_000
    }) { finish("sensor_stall"); return }
    do { try writer.checkpoint(receipt: receipt) } catch { failStorage() }
  }
  private func lifecycle(background value: Bool) {
    background = value
    guard let writer else { return }
    do { try writer.journal(IosRecordingEvent(kind: value ? "entered_background" : "became_active", elapsed_ns: String(elapsed()))) }
    catch { failStorage() }
  }
  private func stopSensors() {
    motion.stopAccelerometerUpdates(); motion.stopGyroUpdates(); motion.stopDeviceMotionUpdates()
    timer?.cancel(); timer = nil
    let current = generation
    DispatchQueue.main.async { self.gps?.stop(generation: current) }
    IosMotionRuntime.release("recording")
  }
  private func finish(_ reason: String) {
    guard let writer else { return }
    stopSensors()
    do { try writer.finish(reason: reason, receipt: elapsed(), date: Self.date()) }
    catch { lastError = "Recording stopped. Reopen the saved record to recover verified data." }
    self.writer = nil
  }
  private func failStorage() {
    stopSensors()
    writer = nil
    lastError = "Recording stopped because its files could not be saved. Reopen the record to check recovery."
  }
  private func lock(reason: String = "account_locked") {
    leaseUntil = 0
    finish(reason)
    generation += 1; store = nil; lastError = nil
  }
  private func snapshot() throws -> String {
    let value = IosRecorderStatus(running: writer != nil, active: writer?.summary(),
      records: writer == nil ? (try store?.list() ?? []) : [], error: lastError)
    return String(decoding: try JSONEncoder().encode(value), as: UTF8.self)
  }
  private static func date() -> String { ISO8601DateFormatter().string(from: Date()) }
}
