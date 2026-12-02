import Foundation

struct IosDriveReference: Codable {
  let rotation_rfu: [[Double]]
  let acceleration_mean: [Double]
  let gyroscope_mean: [Double]
  var sensor_source: String? = nil

  func validate() throws {
    guard rotation_rfu.count == 3, rotation_rfu.allSatisfy({ $0.count == 3 && $0.allSatisfy(\.isFinite) }),
      acceleration_mean.count == 3, gyroscope_mean.count == 3,
      acceleration_mean.allSatisfy(\.isFinite), gyroscope_mean.allSatisfy(\.isFinite) else { throw IosSharedMotionIssue.reference }
    for i in 0..<3 { for j in 0..<3 {
      let dot = zip(rotation_rfu[i], rotation_rfu[j]).reduce(0.0) { $0 + $1.0 * $1.1 }
      guard abs(dot - (i == j ? 1 : 0)) < 1e-6 else { throw IosSharedMotionIssue.reference }
    } }
    let m = rotation_rfu
    let determinant = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
      - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
      + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
    guard abs(determinant - 1) < 1e-6 else { throw IosSharedMotionIssue.reference }
  }
}

struct IosDriveWindow: Codable {
  struct Braking: Codable { let peak_ms: Int; let vertical_peak: Double; let pitch_rate_peak: Double }
  let id: String
  let start_ms: Int
  let end_ms: Int
  let features: [Double]
  let braking_evidence: Braking
}

// Numerical port of Android DriveMotionPipeline, not a second model. Inputs are
// canonical proper acceleration (m/s²), gyro XYZ (rad/s), and a saved reference.
final class IosDriveMotionPipeline {
  private struct Reading { let ns: UInt64; let values: [Double] }
  private var channels = [[Reading](), [Reading]()]
  private var filters = [Filter(), Filter()]
  private var rows = [[Double]]()
  private var grid: UInt64 = 0
  private let origin: UInt64
  private let reference: IosDriveReference
  private let emit: (IosDriveWindow) -> Void
  private(set) var paired = 0
  private(set) var gaps = 0

  init(reference: IosDriveReference, origin: UInt64 = 0, emit: @escaping (IosDriveWindow) -> Void) throws {
    try reference.validate()
    self.reference = reference; self.origin = origin; self.emit = emit
  }
  func reset(at ns: UInt64) {
    channels = [[], []]; filters = [Filter(), Filter()]; rows.removeAll()
    let relative = ns > origin ? ns - origin : 0
    grid = max(grid, ((relative + 19_999_999) / 20_000_000) * 20_000_000)
    gaps += 1
  }
  func accept(channel: Int, ns: UInt64, values: [Double]) throws {
    guard (0...1).contains(channel), values.count == 3, values.allSatisfy(\.isFinite) else { throw IosSharedMotionIssue.reference }
    if ns < origin || channels[channel].last.map({ ns <= $0.ns }) == true { return }
    channels[channel].append(Reading(ns: ns, values: values))
    if channels[channel].count > 512 { channels[channel].removeFirst(channels[channel].count - 512) }
    guard let firstLast = channels[0].last?.ns, let secondLast = channels[1].last?.ns else { return }
    let last = min(firstLast, secondLast)
    while origin + grid <= last {
      let time = Double(grid) / 1_000_000
      var processed = [[Double]?](repeating: nil, count: 2)
      for axis in 0...1 {
        let target = origin + grid
        while channels[axis].count > 1 && channels[axis][1].ns <= target { channels[axis].removeFirst() }
        let first = channels[axis][0]
        let next = channels[axis].count > 1 ? channels[axis][1] : nil
        var sample: [Double]?
        if first.ns == target { sample = first.values }
        else if first.ns < target, let next, next.ns - first.ns <= 60_000_000 {
          let fraction = Double(target - first.ns) / Double(next.ns - first.ns)
          sample = (0..<3).map { (1 - fraction) * first.values[$0] + fraction * next.values[$0] }
        }
        if let filtered = filters[axis].apply(sample, time: time) {
          let offsets = axis == 0 ? reference.acceleration_mean : reference.gyroscope_mean
          let centered = (0..<3).map { filtered[$0] - offsets[$0] }
          let rfu = reference.rotation_rfu.map { row in zip(row, centered).reduce(0.0) { $0 + $1.0 * $1.1 } }
          processed[axis] = [rfu[1], rfu[0], rfu[2]]
        }
      }
      if let acceleration = processed[0], let rotation = processed[1] {
        paired += 1
        rows.append([time] + acceleration + rotation)
        if rows.count > 280 { rows.removeFirst(rows.count - 280) }
        if (grid / 20_000_000 + 1) % 10 == 0 {
          for size in [20, 40, 80, 160, 280] where rows.count >= size {
            let slice = Array(rows.suffix(size))
            let start = Int(slice[0][0]), end = Int(time) + 20
            let peak = slice.indices.min { slice[$0][1] < slice[$1][1] }!
            let nearby = slice[max(0, peak - 7)..<min(size, peak + 8)]
            emit(IosDriveWindow(id: "w-\(start)-\(end)", start_ms: start, end_ms: end, features: try Self.features(slice),
              braking_evidence: .init(peak_ms: Int(slice[peak][0]), vertical_peak: nearby.map { abs($0[3]) }.max()!, pitch_rate_peak: nearby.map { abs($0[5]) }.max()!)))
          }
        }
      } else { rows.removeAll(); gaps += 1 }
      grid += 20_000_000
    }
  }
  private struct Filter {
    private let k = tan(Double.pi * 5 / 50)
    private var x1: [Double]?
    private var x2 = [Double](), y1 = [Double](), y2 = [Double]()
    private var start = 0.0
    mutating func apply(_ value: [Double]?, time: Double) -> [Double]? {
      guard let value else { x1 = nil; return nil }
      if x1 == nil { x1 = value; x2 = value; y1 = value; y2 = value; start = time }
      let norm = 1 / (1 + sqrt(2.0) * k + k * k)
      let b = [k * k * norm, 2 * k * k * norm, k * k * norm]
      let a = [1, 2 * (k * k - 1) * norm, (1 - sqrt(2.0) * k + k * k) * norm]
      let output = (0..<3).map { b[0] * value[$0] + b[1] * x1![$0] + b[2] * x2[$0] - a[1] * y1[$0] - a[2] * y2[$0] }
      x2 = x1!; x1 = value; y2 = y1; y1 = output
      return time - start < 500 ? nil : output
    }
  }
  static func features(_ rows: [[Double]]) throws -> [Double] {
    guard !rows.isEmpty, rows.count <= 280 else { throw IosSharedMotionIssue.reference }
    for index in rows.indices {
      guard rows[index].count == 7, rows[index].allSatisfy(\.isFinite), index == 0 || rows[index][0] - rows[index - 1][0] == 20 else { throw IosSharedMotionIssue.reference }
    }
    var result = [Double]()
    for axis in 1...6 {
      var mean = 0.0, m2 = 0.0, squares = 0.0, low = Double.infinity, high = -Double.infinity
      for (index, row) in rows.enumerated() {
        let value = row[axis], delta = value - mean
        mean += delta / Double(index + 1); m2 += delta * (value - mean); squares += value * value
        low = min(low, value); high = max(high, value)
      }
      result += [mean, sqrt(max(0, m2 / Double(rows.count))), low, high, sqrt(squares / Double(rows.count))]
    }
    struct Phase { let direction: Int; let start: Int; var end: Int; var area: Double }
    var phases = [Phase]()
    let peak = rows.map { abs($0[6]) }.max()!
    if peak > 0 {
      let threshold = 0.25 * peak
      func direction(_ value: Double) -> Int { value >= threshold ? 1 : value <= -threshold ? -1 : 0 }
      var start = 0, sign = direction(rows[0][6])
      for index in 1...rows.count {
        let next = index < rows.count ? direction(rows[index][6]) : 2
        if next == sign { continue }
        if sign != 0 && index - start >= 6 {
          let area = rows[start..<index].reduce(0.0) { $0 + abs($1[6]) } * 0.02
          if let last = phases.last, last.direction == sign {
            phases[phases.count - 1].end = index; phases[phases.count - 1].area += area
          } else { phases.append(Phase(direction: sign, start: start, end: index, area: area)) }
        }
        start = index; sign = next
      }
    }
    result.append(Double(phases.count))
    if phases.count >= 2 {
      let first = phases[0], second = phases[1], smaller = min(first.area, second.area)
      result += [smaller, smaller / max(first.area, second.area), Double(min(first.end - first.start, second.end - second.start)) * 0.02, Double(second.start - first.end) * 0.02]
    } else { result += [0, 0, 0, 0] }
    guard result.count == 35, result.allSatisfy(\.isFinite) else { throw IosSharedMotionIssue.reference }
    return result
  }
}
