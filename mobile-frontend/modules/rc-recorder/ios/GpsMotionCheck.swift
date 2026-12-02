import CoreLocation
import UIKit

enum GpsMotionCheckError: LocalizedError {
  case unavailable
  var errorDescription: String? { "Allow Always location access and enable location services before this check." }
}

// Main-thread-only Core Location owner. Coordinates are never read, retained or sent to JS.
final class GpsMotionCheck: NSObject, CLLocationManagerDelegate {
  private let manager = CLLocationManager()
  private var generation: Int?
  private var started = Date.distantFuture
  private let fix: (Int, Double, Bool) -> Void
  private let failure: (Int) -> Void

  init(fix: @escaping (Int, Double, Bool) -> Void, failure: @escaping (Int) -> Void) {
    self.fix = fix
    self.failure = failure
    super.init()
    manager.delegate = self
  }

  func prepare() throws {
    guard CLLocationManager.locationServicesEnabled(), manager.authorizationStatus == .authorizedAlways,
          (Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String])?.contains("location") == true else {
      throw GpsMotionCheckError.unavailable
    }
  }

  func start(generation id: Int) {
    stop()
    generation = id
    started = Date()
    manager.desiredAccuracy = kCLLocationAccuracyBest
    manager.distanceFilter = kCLDistanceFilterNone
    manager.activityType = .automotiveNavigation
    manager.pausesLocationUpdatesAutomatically = false
    manager.showsBackgroundLocationIndicator = true
    manager.allowsBackgroundLocationUpdates = true
    manager.startUpdatingLocation()
  }

  func stop(generation id: Int? = nil) {
    guard id == nil || id == generation else { return }
    generation = nil
    started = .distantFuture
    manager.stopUpdatingLocation()
    manager.allowsBackgroundLocationUpdates = false
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let id = generation else { return }
    for location in locations where location.timestamp >= started && abs(location.timestamp.timeIntervalSinceNow) <= 10 {
      fix(id, location.horizontalAccuracy, UIApplication.shared.applicationState == .background)
    }
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    guard let id = generation, manager.authorizationStatus != .authorizedAlways else { return }
    stop(generation: id)
    failure(id)
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    guard let id = generation else { return }
    if let error = error as? CLError, error.code == .locationUnknown { return }
    stop(generation: id)
    failure(id)
  }
}
