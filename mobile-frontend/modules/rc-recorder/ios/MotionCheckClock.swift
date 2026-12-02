import Darwin

enum MotionCheckClock {
  static func ticks() -> UInt64 { mach_continuous_time() }
  static func nanoseconds(since start: UInt64, now: UInt64 = ticks()) -> UInt64 {
    guard now >= start else { return 0 }
    var info = mach_timebase_info_data_t()
    mach_timebase_info(&info)
    let delta = now - start, numerator = UInt64(info.numer), denominator = UInt64(info.denom)
    return (delta / denominator) * numerator + (delta % denominator) * numerator / denominator
  }
  private static let secondsPerTick: Double = {
    var info = mach_timebase_info_data_t()
    mach_timebase_info(&info)
    return Double(info.numer) / Double(info.denom) / 1_000_000_000
  }()

  // Includes system sleep, independently of the timestamps supplied by sensors.
  static func now() -> Double { Double(mach_continuous_time()) * secondsPerTick }

  static func elapsed(start: Double, now: Double, duration: Double) -> Double {
    min(duration, max(0, now - start))
  }
}
