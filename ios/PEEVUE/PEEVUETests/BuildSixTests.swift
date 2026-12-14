import Foundation
import MapKit
import Testing

@testable import PEEVUE

@MainActor struct BuildSixTests {
  @Test func ratingOnlyGuest() throws {
    var draft = Draft()
    draft.venueID = "v"
    draft.bathroomID = "b"
    draft.rating = 5
    draft.consent = true
    #expect(draft.ready)
    let json = try #require(
      JSONSerialization.jsonObject(with: draft.submission()) as? [String: Any])
    #expect(json["body"] as? String == "Cleanliness: 5/5")
    draft.highlights = ["Well stocked", "Easy to find"]
    #expect(draft.reviewBody == "Well stocked · Easy to find")
    draft.notes = String(repeating: "x", count: 1500)
    #expect(!draft.ready)
    draft.notes = ""
    draft.highlights = ["No soap"]
    #expect(draft.reviewBody == "Cleanliness: 5/5 · No soap")
  }
  @Test func categoryAndArea() {
    var draft = Draft()
    let candidate = NearbyPlace(
      name: "Test", address: "Test address", distance: 3, venueID: "",
      category: NearbyPlace.categoryFor(.cafe), outsideVegas: true)
    draft.usePlace(candidate, automatic: true)
    #expect(draft.category == "Café")
    #expect(draft.area == "Outside Las Vegas")
    #expect(!draft.consent)
  }
  @Test func inboxPrivacy() {
    func letter(_ id: String, _ from: String, _ to: String, _ read: String? = nil) -> Letter {
      Letter(id: id, sender: from, recipient: to, body: "Sample", created_at: "", read_at: read)
    }
    let box = Mailbox(
      userId: "me",
      messages: [
        letter("1", "a", "me"), letter("2", "blocked", "me"), letter("3", "me", "a"),
        letter("4", "a", "me", "read"), letter("5", "a", "b"),
      ], profiles: [])
    #expect(box.unread(excluding: ["blocked"]).map(\.id) == ["1"])
    #expect(box.visible(excluding: ["blocked"]).map(\.id) == ["1", "3", "4"])
  }
  @Test func profileDefaultsAndOrigin() throws {
    let profile = MemberProfile()
    #expect(!profile.is_public && !profile.share_email && !profile.allow_messages)
    let req = try MemberEndpoint.profile.upload(JSONEncoder().encode(profile), images: [Data([1])])
    #expect(req.url?.absoluteString == "https://peevue.com/api/profile")
    #expect(req.value(forHTTPHeaderField: "Origin") == "https://peevue.com")
    #expect(!req.httpShouldHandleCookies)
    #expect(throws: API.Failure.self) {
      try MemberEndpoint.profile.upload(Data(), images: [Data(), Data()])
    }
  }
  @Test func editingPreservesRevisionAndLimitsPhotos() throws {
    let review = OwnedReview(
      id: "example", updated_at: "revision", visited: "2026-12-10", status: "pending",
      photo_keys: ["first.jpg", "second.jpg"], photos: [], proposed_venue: nil, venues: nil,
      passcode: nil, moderation_note: nil, display_name: "Example", body: "", rating: 4)
    let req = try review.edit(keeping: ["second.jpg"], adding: [Data("new".utf8)])
    let payload = String(decoding: try #require(req.httpBody), as: UTF8.self)
    #expect(req.url?.absoluteString == "https://peevue.com/api/reviews/edit")
    #expect(
      payload.contains("revision") && payload.contains("second.jpg")
        && !payload.contains("first.jpg"))
    #expect(throws: API.Failure.self) { try review.edit(keeping: ["foreign.jpg"], adding: []) }
    #expect(throws: API.Failure.self) {
      try review.edit(keeping: ["first.jpg"], adding: Array(repeating: Data(), count: 5))
    }
  }
}
