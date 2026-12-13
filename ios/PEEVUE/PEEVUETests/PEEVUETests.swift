import Testing
import UIKit

@testable import PEEVUE

@MainActor
struct PEEVUETests {
  @Test func deletionBoundToConfirmedAccount() throws {
    let id = UUID().uuidString
    let req = try Account.deletionRequest(id: id, token: "fixture")
    #expect(req.url?.absoluteString == "https://peevue.com/api/me/delete")
    #expect(req.httpMethod == "POST")
    #expect(!req.httpShouldHandleCookies)
    #expect(req.value(forHTTPHeaderField: "Authorization") == "Bearer fixture")
    #expect(req.value(forHTTPHeaderField: "Origin") == "https://peevue.com")
    let payload = try JSONDecoder().decode([String: String].self, from: #require(req.httpBody))
    #expect(payload == ["account": id, "confirmation": "DELETE"])
  }
  private func sample() -> Draft {
    var d = Draft()
    d.venueID = UUID().uuidString
    d.location = "Lobby near the stairs"
    d.rating = 4
    d.notes = "Soap and towels available."
    d.consent = true
    return d
  }
  @Test func blocksMissingConsentAndOversizedPhotos() {
    var d = sample()
    d.consent = false
    #expect(!d.ready)
    d.consent = true
    d.photos = [Data(repeating: 1, count: 2_097_153)]
    #expect(!d.ready)
    d.photos = Array(repeating: Data([1]), count: 6)
    #expect(!d.ready)
  }
  @Test func submissionMatchesWebsite() throws {
    var d = sample()
    let id = UUID().uuidString
    d.bathroomID = id
    let json = try #require(JSONSerialization.jsonObject(with: d.submission()) as? [String: Any])
    #expect(json["bathroomId"] as? String == id)
    #expect(json["bathroom"] is NSNull)
    #expect(json["venue"] is NSNull)
    #expect(json["consent"] as? Bool == true)
    #expect(json["website"] as? String == "")
    d.venueID = ""
    #expect(!d.ready)
    d.property = "Sample building"
    d.address = "123 Sample Road"
    d.bathroomID = ""
    let proposed = try #require(
      JSONSerialization.jsonObject(with: d.submission()) as? [String: Any])
    #expect(proposed["venueId"] is NSNull)
    #expect((proposed["venue"] as? [String: Any])?["latitude"] is NSNull)
    #expect((proposed["bathroom"] as? [String: String])?["location"] == d.location)
  }
  @Test func requestCarriesFivePhotosAndStableReceipt() throws {
    var d = sample()
    d.photos = Array(repeating: Data("test".utf8), count: 5)
    for _ in 0..<2 {
      let req = try API.request(d)
      #expect(req.url?.absoluteString == "https://peevue.com/api/reviews")
      #expect(req.value(forHTTPHeaderField: "Origin") == "https://peevue.com")
      let body = String(decoding: try #require(req.httpBody), as: UTF8.self)
      #expect(body.components(separatedBy: "name=\"photos\"").count == 6)
      #expect(body.contains(d.receipt))
      #expect(body.contains(d.id))
      #expect(body.hasSuffix("--\r\n"))
    }
  }
  @Test func imageIsScaledAndEncoded() throws {
    let image = UIGraphicsImageRenderer(size: CGSize(width: 1750, height: 875)).image { ctx in
      UIColor.blue.setFill()
      ctx.fill(CGRect(x: 0, y: 0, width: 1750, height: 875))
    }
    let bytes = try JPEG.resize(image)
    #expect(bytes.starts(with: [255, 216]))
    #expect(bytes.count <= 2_097_152)
    #expect(UIImage(data: bytes)?.size.width == 1600)
  }
}

extension PEEVUETests {
  @Test func validatesProviderCallbackAndPKCE() throws {
    #expect(
      LoginFlow.challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
        == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
    #expect(try LoginFlow.code(URL(string: LoginFlow.callback + "?code=example")) == "example")
    for value in [
      "https://auth/callback?code=abc", LoginFlow.callback + "?code=a&code=b",
      LoginFlow.callback + "?error=cancelled",
    ] {
      #expect(throws: API.Failure.self) { try LoginFlow.code(URL(string: value)) }
    }
  }
  @Test func savedAndBlockedContentSurviveRelaunch() throws {
    let suite = UUID().uuidString
    let defaults = try #require(UserDefaults(suiteName: suite))
    defer { defaults.removePersistentDomain(forName: suite) }
    let local = Personal(defaults: defaults)
    let review = Review(
      id: "r", name: "Guest", body: "Text", visited: "2026-01-01", venueId: "v", bathroomId: nil,
      profileId: "public", rating: 4, photos: ["/api/photos/test.jpg"])
    let venue = Venue(
      id: "v", name: "Place", address: "Street", area: "Area", type: "Other",
      access: "Public access", latitude: nil, longitude: nil, score: 4, count: 1,
      photos: review.photos, bathrooms: [])
    local.toggle("v")
    local.blocked["public"] = "Member"
    let again = Personal(defaults: defaults)
    #expect(again.saved.contains("v"))
    #expect(!again.visible(review))
    #expect(again.cover(for: venue, in: [review]) == nil)
    again.blocked.removeAll()
    #expect(again.visible(review))
    again.hidden.insert("r")
    #expect(!again.visible(review))
    #expect(again.cover(for: venue, in: [review]) == nil)
  }
}
