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
  private var collectionPreset = "mn82s_roof_v1"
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
  private var featureStore: IosMotionQueueStore?
  private var features = IosMotionQueue()
  private var pipeline: IosDriveMotionPipeline?
  private var timeline = IosMotionTimeline()
  private var windows = [IosDriveWindow]()
  private var monitoringSession: String?
  private lazy var uploader = IosMotionUploader(actor: queue,
    next: { [weak self] session in self?.features.batches.first { $0.session_id == session } },
    acknowledge: { [weak self] session, batch in
      guard let self else { throw IosRecordingIssue.storage }
      var next = self.features; next.acknowledge(session: session, batch: batch); try self.saveFeatures(next)
    }, complete: { [weak self] session in
      guard let self else { throw IosRecordingIssue.storage }
      var next = self.features; try next.complete(session: session); try self.saveFeatures(next)
    })
  private var pendingCollection: [String: Any]?
  private var check: IosResearchPreflight?
  private var checking = false
  private let clockContext = UUID().uuidString.lowercased()
  private func clockNs() -> UInt64 { UInt64(MotionCheckClock.now() * 1e9) }


  public func definition() -> ModuleDefinition {
    Name("JamJadeIosResearchRecorder")
    Function("modelRegistryVersion") { 1 }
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
          let recordingStore = try IosRecordingStore(root: root, owner: hash, key: key)
          let featureStore = try IosMotionQueueStore(root: root.appendingPathComponent("monitoring"), owner: hash, key: key)
          var restored = try featureStore.load()
          for id in restored.sessions.keys { restored.sessions[id]?.closing = true }
          try featureStore.save(restored); self.store = recordingStore; self.featureStore = featureStore; self.features = restored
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
    Function("newIdentity") { UUID().uuidString.lowercased() }
    AsyncFunction("hash") { (value: String) -> String in
      guard value.utf8.count <= 32768 else { throw IosRecordingIssue.invalid }
      return IosRecordingStore.hash(Data(value.utf8))
    }.runOnQueue(queue)
    AsyncFunction("driveStartIdentity") { (config: String) -> String in
      try self.requireAccess(); guard config.utf8.count <= 1024, self.writer == nil, !self.checking else { throw IosRecordingIssue.busy }
      let identity = IosRecordingStore.hash(Data(config.utf8))
      let id = self.features.startIDs[identity] ?? UUID().uuidString.lowercased()
      var next = self.features; next.startIDs[identity] = id; next.reservation = .init(booking: identity, client: id)
      try self.saveFeatures(next); return id
    }.runOnQueue(queue)
    AsyncFunction("clearDriveStartIdentity") {
      try self.requireAccess(); var next = self.features
      if let reservation = next.reservation { next.startIDs.removeValue(forKey: reservation.booking) }
      next.reservation = nil; try self.saveFeatures(next)
    }.runOnQueue(queue)
    AsyncFunction("startResearchMonitoring") { (config: String) in
      try self.requireAccess()
      guard let writer = self.writer, self.monitoringSession == nil, self.features.sessions.isEmpty,
        let input = try JSONSerialization.jsonObject(with: Data(config.utf8)) as? [String: Any],
        let session = input["session_id"] as? String, UUID(uuidString: session) != nil,
        let referenceInput = input["reference"], let store = self.store else { throw IosRecordingIssue.invalid }
      let reference = try JSONDecoder().decode(IosDriveReference.self, from: JSONSerialization.data(withJSONObject: referenceInput))
      guard reference.sensor_source == IosCanonicalMotion.source else { throw IosSharedMotionIssue.reference }
      let metadata = try store.metadata(writer.manifest.id)
      guard let collection = metadata["collection"] as? [String: Any], collection["protocol_code"] as? String == "MD",
        (collection["session"] as? [String: Any])?["id"] as? String == input["research_session_id"] as? String,
        (collection["mount"] as? [String: Any])?["id"] as? String == input["mount_version_id"] as? String,
        let identity = self.features.reservation else { throw IosSharedMotionIssue.reference }
      self.pipeline = try IosDriveMotionPipeline(reference: reference) { [weak self] in self?.windows.append($0) }
      self.timeline = IosMotionTimeline(); self.windows = []
      var next = self.features; next.sessions[session] = .init(booking: "research", client: identity.client, closing: false)
      next.startIDs.removeValue(forKey: identity.booking); next.reservation = nil
      do { try self.saveFeatures(next); self.monitoringSession = session }
      catch { self.pipeline = nil; throw error }
    }.runOnQueue(queue)
    AsyncFunction("configureDriveUpload") { (config: String) in
      try self.requireAccess()
      guard var input = try JSONSerialization.jsonObject(with: Data(config.utf8)) as? [String: Any],
        let session = input["session_id"] as? String, let binding = self.features.sessions[session],
        self.monitoringSession == session || binding.closing else { throw IosRecordingIssue.invalid }
      input["owner_id"] = self.store!.owner; input["booking_code"] = "research"; input["purpose"] = "research"
      let destination = try JSONDecoder().decode(IosMotionDestination.self, from: JSONSerialization.data(withJSONObject: input))
      _ = try destination.url(); self.uploader.start(destination, finishing: binding.closing)
    }.runOnQueue(queue)
    AsyncFunction("driveUploadStatus") { () -> String in
      try self.requireAccess()
      return try IosRecordingStore.json(["state": self.uploader.state, "session_id": (self.uploader.sessionID() as Any?) ?? NSNull(),
        "finishing": self.features.sessions.values.contains { $0.closing }, "pending_batches": self.features.batches.count,
        "unfinished_sessions": self.features.sessions.keys.filter { $0 != self.monitoringSession }.sorted(),
        "monitoring": self.monitoringSession != nil, "monitoring_session_id": (self.monitoringSession as Any?) ?? NSNull(),
        "monitoring_paired": self.pipeline?.paired ?? 0, "monitoring_gaps": self.pipeline?.gaps ?? 0])
    }.runOnQueue(queue)
    AsyncFunction("readLibrary") { () -> String in
      try self.requireAccess(); return try self.store!.readLibrary()
    }.runOnQueue(queue)
    AsyncFunction("saveLibrary") { (value: String) in
      try self.requireAccess(); guard self.writer == nil, !self.checking else { throw IosRecordingIssue.busy }
      try self.store!.saveLibrary(value)
    }.runOnQueue(queue)
    AsyncFunction("metadata") { (id: String) -> String in
      try self.requireAccess(); return try IosRecordingStore.json(self.store!.metadata(id))
    }.runOnQueue(queue)
    AsyncFunction("saveMetadata") { (id: String, value: String) in
      try self.requireAccess(); guard self.writer == nil, !self.checking else { throw IosRecordingIssue.busy }
      let input = try JSONSerialization.jsonObject(with: Data(value.utf8)) as? [String: Any] ?? [:]
      var previous = try self.store!.metadata(id)
      // Binding/context are immutable. Only observations and server receipts change.
      for key in ["transfer", "observations", "sync"] { if let next = input[key] { previous[key] = next } }
      try self.store!.saveMetadata(id, value: previous)
    }.runOnQueue(queue)
    AsyncFunction("stageCollection") { (value: String) in
      try self.requireAccess(); guard self.writer == nil, !self.checking, value.utf8.count <= 32768,
        let input = try JSONSerialization.jsonObject(with: Data(value.utf8)) as? [String: Any],
        let collection = input["collection"] as? [String: Any], let evidence = collection["preflight"] as? [String: Any],
        let checked = self.check?.evidence, try IosRecordingStore.json(evidence) == IosRecordingStore.json(checked),
        let context = input["context"] as? [String: Any], context["consent"] as? Bool == true,
        context["gps_consent"] as? Bool == true,
        let session = collection["session"] as? [String: Any], let mount = collection["mount"] as? [String: Any],
        session["preset_id"] as? String == self.collectionPreset, mount["preset_id"] as? String == self.collectionPreset,
        context["preset_id"] as? String == self.collectionPreset else { throw IosRecordingIssue.invalid }
      self.pendingCollection = input
    }.runOnQueue(queue)
    AsyncFunction("exportManifest") { (id: String) -> String in
      try self.requireAccess(); guard self.writer == nil else { throw IosRecordingIssue.busy }
      return try self.store!.exportManifest(id)
    }.runOnQueue(queue)
    AsyncFunction("exportChunk") { (id: String, channel: String, index: Int) -> String in
      try self.requireAccess(); guard self.writer == nil else { throw IosRecordingIssue.busy }
      return try self.store!.exportChunk(id, channel: channel, index: index)
    }.runOnQueue(queue)
    Function("motorcycleCollectionVersion") { 1 }
    AsyncFunction("selectCollectionPreset") { (preset: String) in
      try self.requireAccess()
      guard self.writer == nil, !self.checking, ["mn82s_roof_v1", "motorcycle_portrait_v1"].contains(preset) else { throw IosRecordingIssue.invalid }
      self.check = nil; self.collectionPreset = preset
    }.runOnQueue(queue)
    AsyncFunction("collectionCheck") { (mount: String, promise: Promise) in
      guard UIApplication.shared.applicationState == .active, CMPedometer.authorizationStatus() == .authorized,
        UUID(uuidString: mount) != nil else { promise.reject(IosRecordingIssue.unavailable); return }
      self.perform(promise) {
        try self.requireAccess()
        guard self.writer == nil, !self.checking, self.motion.isAccelerometerAvailable, self.motion.isGyroAvailable else { throw IosRecordingIssue.busy }
        try IosMotionRuntime.acquire("recording")
        self.generation += 1; let current = self.generation
        self.check = IosResearchPreflight(mount: mount, clock: self.clockContext, consentedAt: Self.date(), consentNs: self.clockNs(), preset: self.collectionPreset)
        self.checking = true; self.lastError = nil; self.motion.accelerometerUpdateInterval = 0.02; self.motion.gyroUpdateInterval = 0.02
        self.motion.startAccelerometerUpdates(to: self.callbacks) { [weak self] value, error in
          self?.receiveCheck("accelerometer", generation: current, timestamp: value?.timestamp, values: value.map { [$0.acceleration.x, $0.acceleration.y, $0.acceleration.z] }, error: error)
        }
        self.motion.startGyroUpdates(to: self.callbacks) { [weak self] value, error in
          self?.receiveCheck("gyroscope", generation: current, timestamp: value?.timestamp, values: value.map { [$0.rotationRate.x, $0.rotationRate.y, $0.rotationRate.z] }, error: error)
        }
        return "{}"
      }
    }.runOnQueue(.main)
    AsyncFunction("checkStatus") { () -> String in
      try self.requireAccess()
      if self.checking, let check = self.check, self.clockNs() - check.consentNs > 30_000_000_000 {
        self.cancelCheck(); self.lastError = "Hold the mounted phone still and repeat the setup check."
      }
      return try IosRecordingStore.json(["checking": self.checking, "setup_check": (self.check?.evidence as Any?) ?? NSNull(),
        "setup_check_error": (self.lastError as Any?) ?? NSNull(), "setup_progress": ["phase": self.check?.moving == true ? "moving" : "steady",
          "steady_ms": Double(self.check?.steady ?? 0) / 1e6, "required_ms": 5000]])
    }.runOnQueue(queue)
    AsyncFunction("cancelCheck") { self.cancelCheck() }.runOnQueue(queue)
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
      cancelCheck(); finish("access_expired"); throw IosRecordingIssue.access
    }
  }
  private func begin() throws {
    try requireAccess()
    guard writer == nil, !checking, let store else { throw IosRecordingIssue.busy }
    guard motion.isAccelerometerAvailable, motion.isGyroAvailable, motion.isDeviceMotionAvailable,
      CMMotionManager.availableAttitudeReferenceFrames().contains(.xArbitraryZVertical) else { throw IosRecordingIssue.unavailable }
    try IosMotionRuntime.acquire("recording")
    do {
      writer = try IosRecordingWriter(store: store, date: Self.date())
      if var metadata = pendingCollection, let id = writer?.manifest.id {
        var collection = metadata["collection"] as? [String: Any] ?? [:]
        collection["recording_id"] = id; metadata["collection"] = collection
        metadata["started_elapsed_ns"] = String(clockNs())
        try store.saveMetadata(id, value: metadata)
      }
      pendingCollection = nil
    }
    catch { writer = nil; pendingCollection = nil; IosMotionRuntime.release("recording"); throw error }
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
  private func receiveCheck(_ channel: String, generation current: Int, timestamp: Double?, values: [Double]?, error: Error?) {
    guard checking, current == generation else { return }
    guard error == nil, MotionCheckClock.now() < leaseUntil, let timestamp, let values else {
      cancelCheck(); lastError = "Motion readings stopped. Repeat the setup check."; return
    }
    check?.receive(channel, timestamp: timestamp, values: values, now: clockNs())
    if check?.evidence != nil { checking = false; stopSensors() }
  }
  private func cancelCheck() {
    if checking { checking = false; stopSensors() }
    check = nil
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
      if self.pipeline != nil, let timestamp, let values, channel == "device_motion" || channel == "gyroscope" {
        let kind = channel == "gyroscope" ? 1 : 0
        let canonical = kind == 1 ? values : try IosCanonicalMotion.acceleration(user: Array(values[3..<6]), down: Array(values[0..<3]))
        if let point = timeline.project(channel: kind, timestamp: timestamp, receipt: receipt) {
          if point.reset { pipeline?.reset(at: point.ns) }
          try pipeline?.accept(channel: kind, ns: point.ns, values: Array(canonical.prefix(3)))
        }
      }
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
    if ["review_required", "storage_error"].contains(uploader.state), monitoringSession != nil { finish("transfer_interrupted"); return }
    do { try writer.checkpoint(receipt: receipt); try flushFeatures() } catch { failStorage() }
  }
  private func lifecycle(background value: Bool) {
    background = value
    if value { cancelCheck() }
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
    stopMonitoring()
    do { try writer.finish(reason: reason, receipt: elapsed(), date: Self.date()) }
    catch { lastError = "Recording stopped. Reopen the saved record to recover verified data." }
    self.writer = nil
  }
  private func failStorage() {
    stopSensors(); stopMonitoring()
    writer = nil
    lastError = "Recording stopped because its files could not be saved. Reopen the record to check recovery."
  }
  private func lock(reason: String = "account_locked") {
    leaseUntil = 0
    uploader.stop()
    cancelCheck(); pendingCollection = nil; check = nil
    finish(reason)
    generation += 1; store = nil; featureStore = nil; features = IosMotionQueue(); lastError = nil
  }
  private func saveFeatures(_ next: IosMotionQueue) throws {
    guard let featureStore else { throw IosRecordingIssue.storage }
    try featureStore.save(next); features = next
  }
  private func flushFeatures() throws {
    guard let session = monitoringSession, !windows.isEmpty else { return }
    guard features.batches.count < 100 else { throw IosRecordingIssue.storage }
    var next = features; next.batches.append(.init(session_id: session,
      payload: .init(client_batch_id: UUID().uuidString.lowercased(), windows: windows)))
    try saveFeatures(next); windows = []
  }
  private func stopMonitoring() {
    guard let session = monitoringSession else { return }
    do { try flushFeatures(); var next = features; next.sessions[session]?.closing = true; try saveFeatures(next) }
    catch { lastError = "Monitoring stopped. Reconnect to finish pending transfer." }
    monitoringSession = nil; pipeline = nil; windows = []; uploader.finish()
  }
  private func snapshot() throws -> String {
    let value = IosRecorderStatus(running: writer != nil, active: writer?.summary(),
      records: writer == nil ? (try store?.list() ?? []) : [], error: lastError)
    return String(decoding: try JSONEncoder().encode(value), as: UTF8.self)
  }
  private static func date() -> String { ISO8601DateFormatter().string(from: Date()) }
}
