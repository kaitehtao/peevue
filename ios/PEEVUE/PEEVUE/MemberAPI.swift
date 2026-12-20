import Foundation

struct Member: Decodable, Identifiable, Hashable {
  let user_id, display_name: String
  let allow_messages: Bool?
  let bio: String?
  let hasAvatar: Bool?
  var id: String { user_id }
}
struct MemberProfile: Codable {
  var display_name = ""
  var bio = ""
  var is_public = false
  var allow_messages = false
  var share_email = false
  var remove_photo: Bool? = false
}
struct ProfileResponse: Decodable {
  let profile: MemberProfile?
  let avatarUrl: String?
}
struct Directory: Decodable { let members: [Member] }
struct Blocks: Decodable { let blocked: [Member] }
struct Letter: Decodable, Identifiable {
  let id, sender, recipient, body, created_at: String
  var read_at: String?
}
struct Mailbox: Decodable {
  let userId: String
  var messages: [Letter]
  let profiles: [Member]
  func visible(excluding blocked: Set<String>) -> [Letter] {
    messages.filter {
      ($0.sender == userId || $0.recipient == userId) && !blocked.contains($0.sender)
        && !blocked.contains($0.recipient)
    }
  }
  func unread(excluding blocked: Set<String>) -> [Letter] {
    visible(excluding: blocked).filter { $0.recipient == userId && $0.read_at == nil }
  }
}

enum MemberEndpoint: String {
  case me, profile, messages, social, members, admin
  case alerts = "me/alerts"
  case contributors = "admin/contributors"
  case locations = "admin/locations"
  case activity = "me/activity"
  case edit = "reviews/edit"
  func request() -> URLRequest {
    var r = URLRequest(
      url: API.site.appending(path: "api/" + rawValue), cachePolicy: .reloadIgnoringLocalCacheData,
      timeoutInterval: 25)
    if self == .locations { r.url = r.url?.appending(queryItems:[URLQueryItem(name:"tools",value:"1")]) }
    if self == .admin { r.url = r.url?.appending(queryItems: [URLQueryItem(name:"view",value:"mobile")]) }
    r.httpShouldHandleCookies = false
    r.setValue(API.site.absoluteString, forHTTPHeaderField: "Origin")
    return r
  }
  func upload(_ data: Data, images: [Data]) throws -> URLRequest {
    guard self == .edit || self == .profile, images.count <= (self == .profile ? 1 : 5),
      images.allSatisfy({ $0.count <= 2_097_152 })
    else { throw API.Failure("Check your photo selection.") }
    let boundary = UUID().uuidString
    var body = Data()
    func part(_ name: String, _ content: Data, photo: Bool = false) {
      let file = photo ? "; filename=\"image.jpg\"\r\nContent-Type: image/jpeg" : ""
      body.append(
        Data(
          "--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"\(file)\r\n\r\n".utf8))
      body.append(content)
      body.append(Data("\r\n".utf8))
    }
    part(self == .edit ? "edit" : "profile", data)
    for image in images { part(self == .edit ? "photos" : "photo", image, photo: true) }
    body.append(Data("--\(boundary)--\r\n".utf8))
    var req = request()
    req.httpMethod = "POST"
    req.setValue("multipart/form-data; boundary=" + boundary, forHTTPHeaderField: "Content-Type")
    req.httpBody = body
    return req
  }
}
private struct ServerReply: Decodable {
  let ok: Bool?
  let error: String?
}
extension Account {
  private static let privateSession = URLSession(configuration: .ephemeral)
  func memberData(_ request: URLRequest) async throws -> Data {
    guard let id = session?.user.id, let bearer = try await token(), session?.user.id == id else {
      throw API.Failure("Sign in to continue.")
    }
    var req = request
    req.setValue("Bearer " + bearer, forHTTPHeaderField: "Authorization")
    let (data, response) = try await Self.privateSession.data(for: req)
    try Task.checkCancellation()
    guard session?.user.id == id else { throw CancellationError() }
    guard (response as? HTTPURLResponse)?.statusCode == 200 else {
      throw API.Failure(
        (try? JSONDecoder().decode(ServerReply.self, from: data))?.error
          ?? "Check your connection and try again.")
    }
    return data
  }
  func fetchMember<T: Decodable>(_ endpoint: MemberEndpoint) async throws -> T {
    try JSONDecoder().decode(T.self, from: await memberData(endpoint.request()))
  }
  func saveMember(_ req: URLRequest) async throws {
    let reply = try JSONDecoder().decode(ServerReply.self, from: await memberData(req))
    guard reply.ok == true else { throw API.Failure(reply.error ?? "Couldn’t confirm the change.") }
  }
  func action(_ endpoint: MemberEndpoint, _ payload: [String: String]) async throws {
    var req = endpoint.request()
    req.httpMethod = "POST"
    req.httpBody = try JSONEncoder().encode(payload)
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    try await saveMember(req)
  }
}
