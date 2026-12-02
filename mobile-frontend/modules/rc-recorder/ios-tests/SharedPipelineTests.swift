import Foundation

func runSharedPipelineTests() throws {
  let fixture = URL(fileURLWithPath: CommandLine.arguments[1])
  let cases = try JSONSerialization.jsonObject(with: Data(contentsOf: fixture)) as! [[String: Any]]
  var compared = 0
  for source in cases {
    let reference = try JSONDecoder().decode(IosDriveReference.self, from: JSONSerialization.data(withJSONObject: source["reference"]!))
    var windows = [IosDriveWindow]()
    let pipeline = try IosDriveMotionPipeline(reference: reference, origin: 1_000_000_000) { windows.append($0) }
    var readings = [(UInt64, Int, [Double])]()
    for (channel, name) in ["a", "g"].enumerated() {
      for row in source[name] as! [[String: Any]] {
        readings.append((UInt64(row["sensor_timestamp_ns"] as! String)!, channel, (row["values"] as! [NSNumber]).map(\.doubleValue)))
      }
    }
    readings.sort { $0.0 == $1.0 ? $0.1 < $1.1 : $0.0 < $1.0 }
    for (ns, channel, values) in readings { try pipeline.accept(channel: channel, ns: ns, values: values) }
    let expected = source["windows"] as! [[String: Any]]
    precondition(windows.count == expected.count)
    for (index, window) in windows.enumerated() {
      precondition(window.id == expected[index]["id"] as! String)
      let values = (expected[index]["features"] as! [NSNumber]).map(\.doubleValue)
      precondition(values.count == 35)
      for feature in 0..<35 { precondition(abs(values[feature] - window.features[feature]) < 1e-9) }
      compared += 1
    }
    precondition(pipeline.paired > 0)
  }
  let normal = try IosCanonicalMotion.acceleration(user: [0.1, 0, 0], down: [0, 0, -1])
  close(normal[0], 0.980665); close(normal[2], 9.80665); close(normal[5], 9.80665)
  let sideways = try IosCanonicalMotion.acceleration(user: [0, 0.1, 0], down: [-1, 0, 0])
  close(sideways[0], 9.80665); close(sideways[4], 0)
  var timeline = IosMotionTimeline()
  _ = timeline.project(channel: 0, timestamp: 100, receipt: 20_000_000)
  _ = timeline.project(channel: 1, timestamp: 100, receipt: 21_000_000)
  let before = timeline.project(channel: 0, timestamp: 100.02, receipt: 40_000_000)!
  precondition(!before.reset)
  let sleep = timeline.project(channel: 0, timestamp: 100.04, receipt: 2_040_000_000)!
  precondition(sleep.reset && sleep.ns == 2_040_000_000)
  precondition(timeline.project(channel: 0, timestamp: 100.04, receipt: 2_050_000_000) == nil)
  print("Shared model pipeline: \(compared) windows/all 35 features match Android/PHP fixtures; canonical units, independent clocks and interruption re-anchoring passed.")
}
