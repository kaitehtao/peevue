import CoreLocation
import Foundation

struct FinderStatus: Decodable {
  let kind, label: String
  let avoid: [String]
  var symbol: String {
    switch kind {
    case "closed": "×"
    case "restricted": "!"
    case "available": "✓"
    default: "?"
    }
  }
  func allows(_ needs: Set<String>) -> Bool {
    kind != "closed" && needs.isDisjoint(with: avoid)
  }
}

struct RoomField: Decodable {
  let key: String
  let options: [String]
  let limit: Int
}
struct RoomSection: Decodable {
  let title: String
  let fields: [RoomField]
}
struct RoomSummary: Decodable {
  let ratings, lines: [String]
  let lastVisit: String?
}
struct Feed: Decodable {
  var roomForm: [RoomSection]?
  let venues: [Venue]
  let reviews: [Review]
  let contributionsEnabled: Bool
}
struct FacilityInfo: Decodable {
  let description, city: String
  let closed: Bool
}
struct Venue: Decodable, Identifiable {
  let id, name, address, area, type, access: String
  let latitude, longitude: Double?
  let score: Double
  let count: Int
  let photos: [String]
  let bathrooms: [Bathroom]
  var features: [String]?
  var finder: FinderStatus?
  var facility: FacilityInfo?
  var lastVisit: String?
  var hoursLabel: String?
  var cleaned: String?
  var position: CLLocation? {
    guard let latitude, let longitude else { return nil }
    return CLLocation(latitude: latitude, longitude: longitude)
  }
  func matchingRoom(_ needs: Set<String>, _ minimum: Int, urgent: Bool) -> Bathroom? {
    bathrooms.first {
      (!urgent || $0.closed != true) && ($0.score ?? score) >= Double(minimum)
        && needs.isSubset(of: Set($0.features ?? features ?? []))
    }
  }
  func matches(_ text: String) -> Bool {
    text.isEmpty
      || [name, address, area, type, facility?.description ?? "", facility?.city ?? ""].contains { $0.localizedCaseInsensitiveContains(text) }
  }
}
struct Bathroom: Decodable, Identifiable {
  let id, location, gender: String
  var summary: RoomSummary?
  var features: [String]?
  var hoursLabel: String?
  var closed: Bool?
  var score: Double?
}
struct Review: Decodable, Identifiable {
  let id, name, body, visited: String
  let venueId, bathroomId, profileId: String?
  var response: String?
  var observations, photoGroups: [String]?
  let rating: Int
  let photos: [String]
}

struct Draft: Codable, Equatable {
  var id = UUID().uuidString.lowercased()
  var receipt = UUID().uuidString.lowercased()
  var venueID = ""
  var bathroomID = ""
  var location = ""
  var gender = "Not specified"
  var property = ""
  var address = ""
  var area = "Las Vegas area"
  var category = "Public restroom"
  var access = "Ask staff"
  var name = "Guest"
  var rating = 0
  var facilityNote = ""
  var notes = ""
  var highlights = [String]()
  static func summary(rating: Int, notes: String, highlights: [String] = []) -> String {
    let comment = notes.trimmingCharacters(in: .whitespacesAndNewlines)
    let text = (highlights + [comment]).filter { !$0.isEmpty }.joined(separator: " · ")
    if text.utf16.count >= 10 { return text }
    return ["Cleanliness: " + String(rating) + "/5", text].filter { !$0.isEmpty }.joined(
      separator: " · ")
  }
  var reviewBody: String { Self.summary(rating: rating, notes: notes, highlights: highlights) }
  var visited = Date()
  var roomFacts: [String:String]?
  var categories: [String]?
  var consent = false
  var photos: [Data] = []
  var captions = [String](repeating:"",count:5)
  var captioned: String {
    ([reviewBody] + (facilityNote.isEmpty ? [] : ["Facility · " + facilityNote]) + photos.indices.prefix(5).compactMap { i in
      captions[i].isEmpty ? nil : "Photo "+String(i+1)+" · "+captions[i]
    }).joined(separator:"\n")
  }
  static func file(_ user:String) -> URL {
    URL.cachesDirectory.appending(path:"review-"+user+".json")
  }
  static func resume(_ user:String) -> Draft? {
    let url = file(user)
    guard let saved = try? url.resourceValues(forKeys:[.contentModificationDateKey]).contentModificationDate, saved.timeIntervalSinceNow > -604800,
      let data = try? Data(contentsOf:url),var draft = try? JSONDecoder().decode(Draft.self,from:data)
    else { try? FileManager.default.removeItem(at:url);return nil }
    draft.consent = false
    return draft
  }
  func save(_ user:String) throws {
    try JSONEncoder().encode(self).write(to:Self.file(user),options:[.atomic,.completeFileProtection])
  }

  func valid(_ value: String, _ range: ClosedRange<Int>) -> Bool {
    range.contains(value.trimmingCharacters(in: .whitespacesAndNewlines).utf16.count)
  }
  var ready: Bool {
    (venueID.isEmpty
      ? valid(property, 2...120) && valid(address, 8...250) && valid(category, 2...60)
        && bathroomID.isEmpty : true)
      && (!bathroomID.isEmpty || valid(location, 2...120))
      && (1...5).contains(rating) && valid(name, 2...50) && valid(captioned, 10...1500)
      && consent && photos.count <= 5 && photos.allSatisfy { $0.count <= 2_097_152 }
  }
  func submission() throws -> Data {
    guard ready else { throw API.Failure("Check the fields and confirm permission to publish.") }
    let date = DateFormatter()
    date.locale = Locale(identifier: "en_US_POSIX")
    date.timeZone = TimeZone(identifier: "America/Los_Angeles")
    date.dateFormat = "yyyy-MM-dd"
    var json: [String: Any] = [
      "id": id, "name": name, "rating": rating, "body": captioned,
      "roomDetails": ["facts": roomFacts ?? [:], "categories": Array((categories ?? Array(repeating: "Auto", count: 5)).prefix(photos.count)), "emptyPhotos": consent] as [String:Any],
      "visited": date.string(from: visited), "consent": consent, "website": "",
      "venueId": NSNull(), "venue": NSNull(), "bathroomId": NSNull(), "bathroom": NSNull(),
    ]
    if venueID.isEmpty {
      json["venue"] =
        [
          "name": property, "address": address, "area": area, "type": category,
          "access": access, "tags": [String](), "latitude": NSNull(), "longitude": NSNull(),
          "locationSource": "manual",
        ] as [String: Any]
    } else {
      json["venueId"] = venueID
    }
    if bathroomID.isEmpty {
      json["bathroom"] = ["location": location, "gender": gender]
    } else {
      json["bathroomId"] = bathroomID
    }
    return try JSONSerialization.data(withJSONObject: json)
  }
}

enum API {
  static let site = URL(string: "https://peevue.com")!
  static let endpoint = site.appending(path: "api/reviews")
  struct Failure: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
  }
  static func feed() async throws -> Feed {
    let (data, response) = try await URLSession.shared.data(from: endpoint)
    guard (response as? HTTPURLResponse)?.statusCode == 200 else {
      throw Failure("Couldn’t refresh locations. Pull down to retry.")
    }
    return try JSONDecoder().decode(Feed.self, from: data)
  }
  static func request(_ draft: Draft) throws -> URLRequest {
    let boundary = UUID().uuidString
    var body = Data()
    func write(_ string: String) { body.append(contentsOf: string.utf8) }
    write("--\(boundary)\r\nContent-Disposition: form-data; name=\"submission\"\r\n\r\n")
    body.append(try draft.submission())
    write(
      "\r\n--\(boundary)\r\nContent-Disposition: form-data; name=\"receipt\"\r\n\r\n\(draft.receipt)\r\n"
    )
    for (index, photo) in draft.photos.enumerated() {
      write(
        "--\(boundary)\r\nContent-Disposition: form-data; name=\"photos\"; filename=\"photo\(index).jpg\"\r\nContent-Type: image/jpeg\r\n\r\n"
      )
      body.append(photo)
      write("\r\n")
    }
    write("--\(boundary)--\r\n")
    var req = URLRequest(url: endpoint, timeoutInterval: 60)
    req.httpMethod = "POST"
    req.httpShouldHandleCookies = false
    req.setValue(site.absoluteString, forHTTPHeaderField: "Origin")
    req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
    req.httpBody = body
    return req
  }
  static func send(_ draft: Draft, token: String?) async throws {
    struct Result: Decodable { let id, status, error: String? }
    var req = try request(draft)
    if let token { req.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
    let (data, response) = try await URLSession.shared.data(for: req)
    let result = try? JSONDecoder().decode(Result.self, from: data)
    guard let http = response as? HTTPURLResponse, [200, 201].contains(http.statusCode),
      result?.id == draft.id, ["pending", "received"].contains(result?.status ?? "")
    else {
      throw Failure(
        result?.error
          ?? "Submission could not be confirmed. Retry this review to check its receipt.")
    }
  }
}
