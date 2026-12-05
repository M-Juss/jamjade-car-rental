import CoreMotion
import ExpoModulesCore
import Foundation
import UIKit

public final class IosMotionRuntimeModule: Module {
  private let actor = DispatchQueue(label: "com.jamjade.shared-motion")
  private let callbacks = OperationQueue()
  private let motion = CMMotionManager()
  private var gps: GpsMotionCheck?
  private var generation = 0
  private var timer: DispatchSourceTimer?
  private var started: UInt64 = 0
  private var timeline = IosMotionTimeline()
  private var calibration = IosCalibrationGrid()
  private var captureID: String?
  private var captureWall = 0.0
  private var captureExpiry = 0.0
  private var captureReadExpiry = false
  private var rows = [[Double]]()
  private var lastReceipt: [Int: UInt64] = [:]
  private var pipeline: IosDriveMotionPipeline?
  private var windows = [IosDriveWindow]()
  private var activeSession: String?
  private var booking: String?
  private var owner: String?
  private var store: IosMotionQueueStore?
  private var queue = IosMotionQueue()
  private var lastError: String?
  private lazy var uploader = IosMotionUploader(actor: actor,
    next: { [weak self] session in self?.queue.batches.first { $0.session_id == session } },
    acknowledge: { [weak self] session, batch in
      guard let self else { throw IosSharedMotionIssue.storage }
      var next = self.queue; next.acknowledge(session: session, batch: batch); try self.save(next)
    }, complete: { [weak self] session in
      guard let self else { throw IosSharedMotionIssue.storage }
      var next = self.queue; try next.complete(session: session); try self.save(next)
    })

  public func definition() -> ModuleDefinition {
    Name("JamJadeIosMotionRuntime")
    Function("modelRegistryVersion") { 1 }
    OnCreate { self.callbacks.maxConcurrentOperationCount = 1; self.callbacks.underlyingQueue = self.actor }
    Function("capabilities") { ["version": 1, "calibration_protocol": 5, "sensor_source": IosCanonicalMotion.source, "feature_count": 35] as [String: Any] }
    AsyncFunction("beginRentalMotion") { (seconds: Int, promise: Promise) in
      guard self.foregroundMotionAllowed() else { promise.reject(IosSharedMotionIssue.unavailable); return }
      self.perform(promise) {
        guard seconds == 0 || (3...30).contains(seconds), self.captureID == nil, self.activeSession == nil else { throw IosSharedMotionIssue.interrupted }
        let id = UUID().uuidString.lowercased()
        try self.startSensors()
        self.captureID = id; self.captureWall = Date().timeIntervalSince1970 * 1000
        self.captureReadExpiry = seconds == 0
        self.captureExpiry = MotionCheckClock.now() + Double(seconds == 0 ? 4 : seconds + 4)
        return id
      }
    }.runOnQueue(.main)
    AsyncFunction("readRentalMotion") { (id: String) -> String in
      try self.safe {
        guard self.captureID == id else { throw IosSharedMotionIssue.interrupted }
        if self.captureReadExpiry { self.captureExpiry = MotionCheckClock.now() + 4 }
        let result: [String: Any] = ["wallMs": self.captureWall, "clockMs": Double(self.elapsed()) / 1_000_000, "rows": self.rows]
        self.rows.removeAll()
        return try self.json(result)
      }
    }.runOnQueue(actor)
    AsyncFunction("cancelRentalMotion") { (id: String) in if self.captureID == id { self.cancelCapture() } }.runOnQueue(actor)
    AsyncFunction("rentalMonitoringPrepare") { (user: String, code: String, promise: Promise) in
      guard self.foregroundMotionAllowed() else { promise.reject(IosSharedMotionIssue.unavailable); return }
      do { try self.prepareGps() } catch { promise.reject(error); return }
      self.perform(promise) {
        try self.select(user)
        guard self.activeSession == nil, self.captureID == nil, self.queue.sessions.isEmpty,
          !code.isEmpty, code.count <= 100 else { throw IosSharedMotionIssue.access }
        let client = self.queue.startIDs[code] ?? UUID().uuidString.lowercased()
        var next = self.queue; next.startIDs[code] = client
        next.reservation = .init(booking: code, client: client); try self.save(next)
        return client
      }
    }.runOnQueue(.main)
    AsyncFunction("rentalMonitoringDiscardStart") {
      try self.safe {
        var next = self.queue
        if let reservation = next.reservation { next.startIDs.removeValue(forKey: reservation.booking) }
        next.reservation = nil; if self.store != nil { try self.save(next) }
      }
    }.runOnQueue(actor)
    AsyncFunction("rentalMonitoringStart") { (config: String, promise: Promise) in
      guard self.foregroundMotionAllowed() else { promise.reject(IosSharedMotionIssue.unavailable); return }
      do { try self.prepareGps() } catch { promise.reject(error); return }
      self.actor.async {
        do {
          let input = try JSONDecoder().decode(IosMotionDestination.self, from: Data(config.utf8))
          _ = try input.url()
          try self.select(input.owner_id)
          guard let reference = input.reference, reference.sensor_source == IosCanonicalMotion.source,
            self.queue.reservation?.booking == input.booking_code, self.activeSession == nil, self.captureID == nil else { throw IosSharedMotionIssue.reference }
          try reference.validate()
          try self.startSensors()
          do {
            var next = self.queue
            next.sessions[input.session_id] = .init(booking: input.booking_code, client: next.reservation!.client, closing: false)
            next.reservation = nil; next.startIDs.removeValue(forKey: input.booking_code); try self.save(next)
            self.activeSession = input.session_id; self.booking = input.booking_code
            self.pipeline = try IosDriveMotionPipeline(reference: reference) { [weak self] window in self?.windows.append(window) }
            self.uploader.start(input)
          } catch {
            if self.activeSession != nil { self.stopInternal() } else { self.stopSensors() }
            throw error
          }
          let current = self.generation
          DispatchQueue.main.async {
            let valid = self.actor.sync { self.activeSession == input.session_id && self.generation == current }
            guard valid, UIApplication.shared.applicationState == .active else {
              self.actor.async { self.stopInternal(); promise.reject(IosSharedMotionIssue.access) }; return
            }
            self.gps?.start(generation: current)
            promise.resolve(nil)
          }
        } catch { promise.reject(self.publicIssue(error)) }
      }
    }.runOnQueue(.main)
    AsyncFunction("rentalMonitoringStop") { self.stopInternal() }.runOnQueue(actor)
    AsyncFunction("rentalMonitoringLock") { self.lock() }.runOnQueue(actor)
    AsyncFunction("rentalMonitoringStatus") { (user: String) -> String in
      try self.safe {
        try self.select(user)
        let unfinished = self.queue.sessions.map { ["id": $0.key, "booking_code": $0.value.booking] }
        return try self.json(["active": self.activeSession != nil, "booking_code": self.booking ?? NSNull(),
          "error": self.lastError ?? NSNull(), "state": self.uploader.state,
          "pending_batches": self.queue.batches.count, "unfinished": unfinished])
      }
    }.runOnQueue(actor)
    AsyncFunction("rentalMonitoringRecover") { (config: String, promise: Promise) in
      guard UIApplication.shared.applicationState == .active else { promise.reject(IosSharedMotionIssue.access); return }
      self.actor.async {
        do {
          try self.safe {
            let input = try JSONDecoder().decode(IosMotionDestination.self, from: Data(config.utf8))
            _ = try input.url(); try self.select(input.owner_id)
            guard self.activeSession == nil, self.captureID == nil, let binding = self.queue.sessions[input.session_id],
              binding.booking == input.booking_code, binding.closing else { throw IosSharedMotionIssue.access }
            self.uploader.start(input, finishing: true)
          }
          promise.resolve(nil)
        } catch { promise.reject(self.publicIssue(error)) }
      }
    }.runOnQueue(.main)
    AsyncFunction("rentalMonitoringDiscardCompleted") { (user: String, code: String, session: String) in
      try self.safe {
        try self.select(user)
        guard self.queue.sessions[session]?.booking == code else { return }
        if self.activeSession == session { self.stopInternal() }
        if self.uploader.sessionID() == session { self.uploader.stop() }
        var next = self.queue; next.discard(session: session); try self.save(next)
      }
    }.runOnQueue(actor)
    OnAppEntersBackground { self.actor.async { self.cancelCapture() } }
    OnAppBecomesActive { self.actor.async { self.health() } }
    OnDestroy { self.actor.async { self.lock() } }
  }

  private func foregroundMotionAllowed() -> Bool {
    UIApplication.shared.applicationState == .active && CMPedometer.authorizationStatus() == .authorized
  }
  private func prepareGps() throws {
    if gps == nil {
      gps = GpsMotionCheck(fix: { _, _, _ in }, failure: { [weak self] id in
        guard let self else { return }
        self.actor.async { if self.generation == id && self.activeSession != nil { self.lastError = "Location access was interrupted. Resume monitoring after checking Settings."; self.stopInternal() } }
      })
    }
    try gps?.prepare()
  }
  private func perform(_ promise: Promise, _ action: @escaping () throws -> String) {
    actor.async { do { promise.resolve(try action()) } catch { promise.reject(self.publicIssue(error)) } }
  }
  private func publicIssue(_ error: Error) -> Error { error as? IosSharedMotionIssue ?? IosSharedMotionIssue.storage }
  private func safe<T>(_ action: () throws -> T) throws -> T { do { return try action() } catch { throw publicIssue(error) } }
  private func json(_ value: [String: Any]) throws -> String { String(decoding: try JSONSerialization.data(withJSONObject: value), as: UTF8.self) }
  private func elapsed() -> UInt64 { MotionCheckClock.nanoseconds(since: started) }
  private func select(_ user: String) throws {
    let hash = try IosRecordingKey.ownerHash(user)
    if owner == hash { return }
    lock()
    let support = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
    let root = support.appendingPathComponent("jamjade-ios-motion-runtime-v1").appendingPathComponent(hash)
    let existing = FileManager.default.fileExists(atPath: root.appendingPathComponent("features.enc").path)
    let originalRoot = support.appendingPathComponent("jamjade-ios-recordings-v3").appendingPathComponent(hash)
    let oldFiles = (try? FileManager.default.contentsOfDirectory(atPath: originalRoot.path).isEmpty) == false
    let key = try IosRecordingKey.load(owner: hash, existingFiles: existing || oldFiles)
    let store = try IosMotionQueueStore(root: root, owner: hash, key: key)
    var restored = try store.load()
    // Native runtime loss seals every prior session for transfer only.
    for id in restored.sessions.keys { restored.sessions[id]!.closing = true }
    try store.save(restored)
    self.store = store; owner = hash; queue = restored
  }
  private func save(_ next: IosMotionQueue) throws {
    guard let store else { throw IosSharedMotionIssue.storage }
    try store.save(next); queue = next
  }
  private func startSensors() throws {
    guard motion.isGyroAvailable, motion.isAccelerometerAvailable, motion.isDeviceMotionAvailable,
      CMMotionManager.availableAttitudeReferenceFrames().contains(.xArbitraryZVertical) else { throw IosSharedMotionIssue.unavailable }
    try IosMotionRuntime.acquire("shared-motion")
    generation += 1; let current = generation
    started = MotionCheckClock.ticks(); timeline = IosMotionTimeline(); calibration = IosCalibrationGrid()
    lastReceipt = [:]; rows = []; windows = []; lastError = nil
    motion.gyroUpdateInterval = 0.02; motion.deviceMotionUpdateInterval = 0.02
    motion.startGyroUpdates(to: callbacks) { [weak self] value, error in
      self?.receive(channel: 1, generation: current, timestamp: value?.timestamp,
        values: value.map { [$0.rotationRate.x, $0.rotationRate.y, $0.rotationRate.z] }, error: error)
    }
    motion.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: callbacks) { [weak self] value, error in
      let values = value.flatMap { try? IosCanonicalMotion.acceleration(user: [$0.userAcceleration.x, $0.userAcceleration.y, $0.userAcceleration.z], down: [$0.gravity.x, $0.gravity.y, $0.gravity.z]) }
      self?.receive(channel: 0, generation: current, timestamp: value?.timestamp, values: values, error: error)
    }
    let timer = DispatchSource.makeTimerSource(queue: actor)
    timer.schedule(deadline: .now() + 1, repeating: 1); timer.setEventHandler { [weak self] in self?.health() }
    self.timer = timer; timer.resume()
  }
  private func receive(channel: Int, generation current: Int, timestamp: Double?, values: [Double]?, error: Error?) {
    guard current == generation, captureID != nil || activeSession != nil else { return }
    guard error == nil, let timestamp, let values, values.allSatisfy(\.isFinite), callbacks.operationCount <= 256 else {
      lastError = "Motion readings were interrupted. Park safely and resume monitoring."; cancelCapture(); stopInternal(); return
    }
    let receipt = elapsed()
    guard receipt < 28_800_000_000_000 else { cancelCapture(); stopInternal(); return }
    guard let projected = timeline.project(channel: channel, timestamp: timestamp, receipt: receipt) else { return }
    lastReceipt[channel] = receipt
    if projected.reset { calibration.reset(at: projected.ns); pipeline?.reset(at: projected.ns) }
    if captureID != nil {
      rows += calibration.accept(channel: channel, ns: projected.ns, values: values)
      if rows.count > 2000 { cancelCapture() }
    } else if let pipeline {
      do {
        try pipeline.accept(channel: channel, ns: projected.ns, values: Array(values.prefix(3)))
        if windows.count >= 75 { try flush() }
      } catch { lastError = "Motion storage is full. Reconnect to finish pending transfer."; stopInternal() }
    }
  }
  private func health() {
    guard captureID != nil || activeSession != nil else { return }
    let now = elapsed()
    if captureID != nil && MotionCheckClock.now() > captureExpiry { cancelCapture(); return }
    if now >= 28_800_000_000_000 || (0...1).contains(where: { channel in
      guard let last = lastReceipt[channel] else { return now > 3_000_000_000 }
      return now >= last && now - last > 3_000_000_000
    }) {
      lastError = "Motion readings were interrupted. Park safely and resume monitoring."; cancelCapture(); stopInternal(); return
    }
    if activeSession != nil {
      if ["review_required", "storage_error"].contains(uploader.state) { lastError = "Monitoring stopped. Reconnect to finish pending transfer."; stopInternal(); return }
      do { try flush() } catch { lastError = "Motion storage is unavailable. Reconnect to finish pending transfer."; stopInternal() }
    }
  }
  private func flush() throws {
    guard let activeSession, !windows.isEmpty else { return }
    guard queue.batches.count < 100 else { throw IosSharedMotionIssue.storage }
    var next = queue
    next.batches.append(.init(session_id: activeSession, payload: .init(client_batch_id: UUID().uuidString.lowercased(), windows: windows)))
    try save(next); windows.removeAll()
  }
  private func stopSensors() {
    motion.stopGyroUpdates(); motion.stopDeviceMotionUpdates(); timer?.cancel(); timer = nil
    let current = generation
    DispatchQueue.main.async { self.gps?.stop(generation: current) }
    IosMotionRuntime.release("shared-motion")
  }
  private func cancelCapture() {
    guard captureID != nil else { return }
    stopSensors(); captureID = nil; rows = []
  }
  private func stopInternal() {
    guard let activeSession else { return }
    stopSensors()
    do {
      try flush()
      var next = queue; next.sessions[activeSession]?.closing = true; try save(next)
    } catch { lastError = "Readings stopped; pending transfer needs storage recovery." }
    self.activeSession = nil; pipeline = nil; windows = []
    uploader.finish()
  }
  private func lock() {
    uploader.stop(); cancelCapture(); stopInternal(); generation += 1
    owner = nil; store = nil; queue = IosMotionQueue(); booking = nil
  }
}
