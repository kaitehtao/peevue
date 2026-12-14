import CoreLocation
import Foundation
import MapKit
import Testing

@testable import PEEVUE

@MainActor
struct PhotoLookupTests {
  private func place(_ meters: Double = 10, venue: String = "", name: String = "Cafe")
    -> NearbyPlace
  {
    NearbyPlace(name: name, address: "123 Main St, Las Vegas, NV", distance: meters, venueID: venue)
  }

  @Test func choosesClosestAndReusesExistingVenue() throws {
    let options = NearbyPlace.ranked([
      place(75, name: "Shop"), place(), place(12, venue: "known"), place(210, name: "Park"),
    ])
    #expect(options.count == 2)
    let match = try #require(NearbyPlace.automatic(options, accuracy: 15))
    var draft = Draft()
    draft.usePlace(match, automatic: true)
    #expect(draft.venueID == "known")
    #expect(draft.property.isEmpty)
    #expect(!draft.consent)
  }

  @Test func noGuessForPoorAccuracyOrDistantResults() {
    #expect(NearbyPlace.automatic([], accuracy: 5) == nil)
    #expect(NearbyPlace.automatic([place()], accuracy: 90) == nil)
    #expect(NearbyPlace.automatic([place()], accuracy: -1) == nil)
    #expect(NearbyPlace.automatic([place(80)], accuracy: 10) == nil)
  }

  @Test func protectsManualInputAndSelectedPlaces() {
    var d = Draft()
    d.property = "My business"
    d.usePlace(place(), automatic: true)
    #expect(d.property == "My business")
    #expect(d.address.isEmpty)
    d.property = ""
    d.address = "Entered address"
    d.usePlace(place(), automatic: true)
    #expect(d.address == "Entered address")
    d.address = ""
    d.venueID = "chosen"
    d.bathroomID = "room"
    d.usePlace(place(), automatic: true)
    #expect(d.venueID == "chosen" && d.bathroomID == "room")
    d.consent = true
    d.usePlace(place(), automatic: false)
    #expect(d.venueID.isEmpty && d.bathroomID.isEmpty && !d.consent)
  }

  @Test func mapsBusinessFillsDraftWithoutSendingDevicePosition() throws {
    guard #available(iOS 26, *) else { return }
    let origin = CLLocation(latitude: 36.12, longitude: -115.17)
    let address = MKAddress(fullAddress: "123 Main St, Las Vegas, NV", shortAddress: nil)
    let item = MKMapItem(location: origin, address: address)
    item.name = "Cafe"
    let option = try #require(NearbyPlace.applePlace(item, from: origin))
    var d = Draft()
    d.location = "Lobby"
    d.notes = "Towels available"
    d.rating = 4
    d.usePlace(option, automatic: true)
    #expect(d.property == "Cafe")
    #expect(d.address == "123 Main St, Las Vegas, NV")
    #expect(!d.ready)
    d.consent = true
    let json = try #require(JSONSerialization.jsonObject(with: d.submission()) as? [String: Any])
    let venue = try #require(json["venue"] as? [String: Any])
    #expect(venue["latitude"] is NSNull && venue["longitude"] is NSNull)
    #expect(venue["address"] as? String == d.address)
  }
}
