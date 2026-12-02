import CoreMotion
import ExpoModulesCore
import UIKit

private struct MotionCheckError: LocalizedError {
  let message: String
  var errorDescription: String? { message }
}

public final class IosMotionCheckModule: Module {
  private let motion = CMMotionManager()
  private let queue = DispatchQueue(label: "com.jamjade.ios-motion-check")
  private let callbacks = OperationQueue()
  private var gps: GpsMotionCheck?
  private var gpsStatistics = GpsCheckStatistics()
  private var channels = [String: MotionCheckStatistics]()
  private var generation = 0
  private var started = 0.0
  private var continuousStarted = 0.0
  private var ended = 0.0
  private var running = false
  private var background = false
  private var reason = "not_started"
  private var duration = 60.0

  public func definition() -> ModuleDefinition {
    // Deliberately not JamJadeRcRecorder: diagnostics cannot satisfy recording,
    // calibration, upload or release capability checks.
    Name("JamJadeIosMotionCheck")

    OnCreate {
      self.callbacks.maxConcurrentOperationCount = 1
      self.callbacks.underlyingQueue = self.queue
    }
    AsyncFunction("start") { (consent: Bool, gpsConsent: Bool, durationSeconds: Int) -> [String: Any] in
      guard consent, UIApplication.shared.applicationState == .active else {
        throw MotionCheckError(message: "Agree to the motion check while JamJade is open.")
      }
      guard let duration = MotionCheckDuration.resolve(seconds: durationSeconds, includesGps: gpsConsent) else {
        throw MotionCheckError(message: "Choose a 60-second check or a 10-minute GPS and motion check.")
      }
      if gpsConsent {
        if self.gps == nil {
          self.gps = GpsMotionCheck(fix: { [weak self] id, accuracy, inBackground in
            guard let self else { return }
            self.queue.async {
              self.expireIfNeeded()
              guard self.running, self.generation == id else { return }
              self.gpsStatistics.receive(elapsed: MotionCheckClock.elapsed(start: self.continuousStarted, now: MotionCheckClock.now(), duration: self.duration),
                                         background: inBackground, accuracy: accuracy)
            }
          }, failure: { [weak self] id in
            guard let self else { return }
            self.queue.async { if self.generation == id { self.finish("location_error") } }
          })
        }
        try self.gps?.prepare()
      }
      let result = try self.queue.sync { try self.start(includeGps: gpsConsent, duration: duration) }
      if gpsConsent { self.gps?.start(generation: self.queue.sync { self.generation }) }
      return result
    }.runOnQueue(.main)
    AsyncFunction("status") { () -> [String: Any] in
      self.expireIfNeeded()
      return self.snapshot()
    }.runOnQueue(queue)
    AsyncFunction("stop") { () -> [String: Any] in
      self.finish("stopped")
      return self.snapshot()
    }.runOnQueue(queue)
    AsyncFunction("clear") {
      self.finish("stopped")
      self.channels.removeAll()
      self.gpsStatistics = GpsCheckStatistics()
      self.duration = 60
      self.started = 0
      self.continuousStarted = 0
      self.ended = 0
      self.reason = "not_started"
    }.runOnQueue(queue)
    OnAppEntersBackground {
      self.queue.async { self.background = true }
    }
    OnAppBecomesActive {
      self.queue.async {
        self.background = false
        self.expireIfNeeded()
      }
    }
    OnDestroy {
      self.queue.async {
        self.finish("stopped")
        self.channels.removeAll()
      }
    }
  }

  private func start(includeGps: Bool, duration: Double) throws -> [String: Any] {
    guard !running else { throw MotionCheckError(message: "A motion check is already running.") }
    guard motion.isAccelerometerAvailable, motion.isGyroAvailable, motion.isDeviceMotionAvailable,
          CMMotionManager.availableAttitudeReferenceFrames().contains(.xArbitraryZVertical) else {
      throw MotionCheckError(message: "This device does not provide the motion sensors required for this check.")
    }
    try IosMotionRuntime.acquire("diagnostic")
    self.duration = duration
    generation += 1
    let current = generation
    started = ProcessInfo.processInfo.systemUptime
    continuousStarted = MotionCheckClock.now()
    ended = 0
    background = false
    reason = "running"
    gpsStatistics = GpsCheckStatistics(enabled: includeGps)
    channels = ["accelerometer": MotionCheckStatistics(), "gyroscope": MotionCheckStatistics(), "device_motion": MotionCheckStatistics()]
    running = true
    motion.accelerometerUpdateInterval = 0.02
    motion.gyroUpdateInterval = 0.02
    motion.deviceMotionUpdateInterval = 0.02
    motion.startAccelerometerUpdates(to: callbacks) { [weak self] data, error in
      guard let self else { return }
      self.receive("accelerometer", generation: current, timestamp: data?.timestamp, error: error,
                   valid: data.map { [$0.acceleration.x, $0.acceleration.y, $0.acceleration.z].allSatisfy(\.isFinite) } ?? false)
    }
    motion.startGyroUpdates(to: callbacks) { [weak self] data, error in
      guard let self else { return }
      self.receive("gyroscope", generation: current, timestamp: data?.timestamp, error: error,
                   valid: data.map { [$0.rotationRate.x, $0.rotationRate.y, $0.rotationRate.z].allSatisfy(\.isFinite) } ?? false)
    }
    motion.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: callbacks) { [weak self] data, error in
      guard let self else { return }
      let valid = data.map {
        [$0.gravity.x, $0.gravity.y, $0.gravity.z, $0.userAcceleration.x, $0.userAcceleration.y,
         $0.userAcceleration.z, $0.rotationRate.x, $0.rotationRate.y, $0.rotationRate.z,
         $0.attitude.quaternion.x, $0.attitude.quaternion.y, $0.attitude.quaternion.z, $0.attitude.quaternion.w].allSatisfy(\.isFinite)
      } ?? false
      self.receive("device_motion", generation: current, timestamp: data?.timestamp, error: error, valid: valid)
    }
    queue.asyncAfter(deadline: .now() + duration) { [weak self] in
      guard let self, self.generation == current else { return }
      self.expireIfNeeded()
    }
    return snapshot()
  }

  private func receive(_ channel: String, generation current: Int, timestamp: Double?, error: Error?, valid: Bool) {
    guard running, current == generation else { return }
    expireIfNeeded()
    guard running else { return }
    if error != nil { finish("sensor_error"); return }
    channels[channel]?.receive(timestamp: timestamp ?? .nan, now: ProcessInfo.processInfo.systemUptime,
                               started: started, deliveryElapsed: MotionCheckClock.elapsed(start: continuousStarted, now: MotionCheckClock.now(), duration: duration),
                               background: background, valid: valid)
  }

  private func expireIfNeeded() {
    if running && MotionCheckClock.now() >= continuousStarted + duration { finish("completed") }
  }

  private func finish(_ stopReason: String) {
    guard running else { return }
    running = false
    IosMotionRuntime.release("diagnostic")
    ended = MotionCheckClock.elapsed(start: continuousStarted, now: MotionCheckClock.now(), duration: duration)
    reason = stopReason
    motion.stopAccelerometerUpdates()
    motion.stopGyroUpdates()
    motion.stopDeviceMotionUpdates()
    let current = generation
    DispatchQueue.main.async { self.gps?.stop(generation: current) }
  }

  private func snapshot() -> [String: Any] {
    let elapsed = started == 0 ? 0 : running ? MotionCheckClock.elapsed(start: continuousStarted, now: MotionCheckClock.now(), duration: duration) : ended
    return [
      "version": 4, "running": running, "reason": reason,
      "elapsed_ms": elapsed * 1000, "duration_ms": duration * 1000,
      "requested_hz": 50,
      "channels": channels.mapValues { $0.snapshot(elapsed: elapsed) },
      "gps": gpsStatistics.snapshot(elapsed: elapsed),
    ]
  }
}
