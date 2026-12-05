import Foundation

// One bounded response per request. The delegate never follows redirects or
// accepts cookies, and never logs credentials or feature values.
private final class IosMotionResponse: NSObject, URLSessionDataDelegate {
  private var bytes = Data()
  private var status = 0
  private var tooLarge = false
  private let finish: (Int, Data?) -> Void
  init(finish: @escaping (Int, Data?) -> Void) { self.finish = finish }
  func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) { completionHandler(nil) }
  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                  completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
    status = (response as? HTTPURLResponse)?.statusCode ?? 0
    if response.expectedContentLength > 65_536 { tooLarge = true; completionHandler(.cancel) }
    else { completionHandler(.allow) }
  }
  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
    if bytes.count + data.count > 65_536 { tooLarge = true; dataTask.cancel() }
    else { bytes.append(data) }
  }
  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    finish(status, error == nil && !tooLarge ? bytes : nil)
    session.finishTasksAndInvalidate()
  }
}

enum IosMotionAcknowledgment {
  static func accepts(data: Data?, status: Int, batch: IosMotionBatch?, session: String, expectedModel: String = "4812bc8090d396b414db06ed9e6373b078ba610d43e4adf5e7fbf54133c14d18") -> Bool {
    guard (200..<300).contains(status), let data, data.count <= 65_536,
      let response = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], response["success"] as? Bool == true,
      let value = response["data"] as? [String: Any] else { return false }
    guard let batch else { return value["id"] as? String == session && value["status"] as? String == "stopped" }
    guard value["version"] as? String == "rc-demo-inference-v1",
      value["model_sha256"] as? String == expectedModel,
      let predictions = value["predictions"] as? [[String: Any]], predictions.count == batch.payload.windows.count else { return false }
    return zip(predictions, batch.payload.windows).allSatisfy { $0.0["id"] as? String == $0.1.id }
  }
}

// All state belongs to the native motion actor. Tokens exist only in memory.
final class IosMotionUploader {
  private let actor: DispatchQueue
  private let next: (String) throws -> IosMotionBatch?
  private let acknowledge: (String, String) throws -> Void
  private let complete: (String) throws -> Void
  private var destination: IosMotionDestination?
  private var generation = 0
  private var failures = 0
  private var draining = false
  private var task: URLSessionTask?
  private var session: URLSession?
  private var scheduled: DispatchWorkItem?
  private(set) var state = "stopped"
  init(actor: DispatchQueue, next: @escaping (String) throws -> IosMotionBatch?, acknowledge: @escaping (String, String) throws -> Void,
       complete: @escaping (String) throws -> Void) {
    self.actor = actor; self.next = next; self.acknowledge = acknowledge; self.complete = complete
  }
  func start(_ destination: IosMotionDestination, finishing: Bool = false) {
    stop(); self.destination = destination; draining = finishing; state = "waiting"; send()
  }
  func stop() {
    generation += 1; scheduled?.cancel(); scheduled = nil
    task?.cancel(); task = nil; session?.invalidateAndCancel(); session = nil
    destination = nil; failures = 0; draining = false; state = "stopped"
  }
  @discardableResult func finish() -> Bool {
    guard destination != nil else { return false }
    draining = true; scheduled?.cancel(); scheduled = nil
    if task == nil { send() }
    return true
  }
  func sessionID() -> String? { destination?.session_id }
  private func later(_ seconds: Double) {
    let current = generation
    let item = DispatchWorkItem { [weak self] in guard let self, current == self.generation else { return }; self.send() }
    scheduled = item; actor.asyncAfter(deadline: .now() + seconds, execute: item)
  }
  private func send() {
    guard let destination, task == nil else { return }
    let batch: IosMotionBatch?
    do { batch = try next(destination.session_id) } catch { state = "storage_error"; self.destination = nil; return }
    if batch == nil && !draining { state = "waiting"; later(1); return }
    let url: URL, body: Data
    do { url = try destination.url(closing: batch == nil); body = try batch.map { try JSONEncoder().encode($0.payload) } ?? Data("{}".utf8) }
    catch { state = "review_required"; self.destination = nil; return }
    let current = generation
    var request = URLRequest(url: url); request.httpMethod = "POST"; request.httpBody = body
    request.setValue("Bearer \(destination.token)", forHTTPHeaderField: "Authorization")
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("application/json", forHTTPHeaderField: "Accept")
    request.setValue("1", forHTTPHeaderField: "ngrok-skip-browser-warning")
    let response = IosMotionResponse { [weak self] status, data in
      guard let self else { return }
      self.actor.async {
        guard current == self.generation else { return }
        self.task = nil; self.session = nil
        if IosMotionAcknowledgment.accepts(data: data, status: status, batch: batch, session: destination.session_id, expectedModel: destination.model_sha256 ?? "4812bc8090d396b414db06ed9e6373b078ba610d43e4adf5e7fbf54133c14d18") {
          do {
            if let batch { try self.acknowledge(destination.session_id, batch.payload.client_batch_id) }
            else { try self.complete(destination.session_id); self.stop(); return }
          } catch { self.state = "storage_error"; self.destination = nil; return }
          self.failures = 0; self.state = "waiting"; self.later(0)
        } else if [401, 403, 404, 409, 422].contains(status) {
          self.state = "review_required"; self.destination = nil
        } else {
          self.failures = min(6, self.failures + 1); self.state = "retrying"; self.later(min(30, pow(2, Double(self.failures))))
        }
      }
    }
    let config = URLSessionConfiguration.ephemeral
    config.urlCache = nil; config.httpCookieStorage = nil; config.httpShouldSetCookies = false
    config.urlCredentialStorage = nil
    config.timeoutIntervalForRequest = 20; config.timeoutIntervalForResource = 30
    let delegates = OperationQueue(); delegates.maxConcurrentOperationCount = 1
    let session = URLSession(configuration: config, delegate: response, delegateQueue: delegates)
    let task = session.dataTask(with: request)
    self.session = session; self.task = task; state = "sending"; task.resume()
  }
}
