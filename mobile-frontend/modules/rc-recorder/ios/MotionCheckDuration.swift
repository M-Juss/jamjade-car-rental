enum MotionCheckDuration {
  static func resolve(seconds: Int, includesGps: Bool) -> Double? {
    if seconds == 60 || (seconds == 600 && includesGps) { return Double(seconds) }
    return nil
  }
}
