import Testing
import UIKit

@testable import PEEVUE

@MainActor
struct PEEVUETests {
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
