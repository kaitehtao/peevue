import Testing
import Foundation
@testable import PEEVUE

struct FinderTests {
  @Test func nearbyFallbackKeepsReviewedMatchesFirst() {
    #expect(NearbyFallback.needed([]))
    #expect(NearbyFallback.needed([9000, .infinity]))
    #expect(!NearbyFallback.needed([9000, 5 * 1609.344]))
    #expect(!NearbyFallback.needed([0]))
  }
  @Test func noMixingRoomFeatures() throws {
    let data = #"{"id":"v","name":"Park","address":"Park","area":"LA","access":"Public access","type":"Park","score":5,"count":2,"photos":[],"bathrooms":[{"id":"a","location":"East","gender":"Family","features":["Family"],"score":5,"closed":true},{"id":"b","location":"West","gender":"Unisex","features":["Accessible"],"score":3}]}"#
    let venue = try JSONDecoder().decode(Venue.self, from: Data(data.utf8))
    #expect(venue.matchingRoom(["Family","Accessible"],0,urgent:false) == nil)
    #expect(venue.matchingRoom(["Family"],0,urgent:true) == nil)
    #expect(venue.matchingRoom(["Accessible"],4,urgent:true) == nil)
    #expect(venue.matchingRoom(["Accessible"],3,urgent:true)?.id == "b")
  }
  @Test func closerAcrossBarrierDoesNotBeatFastRoute() {
    let plan = TravelPlan(results:["a":.unreachable,"b":.time(480),"c":.time(80),"d":.unknown,"e":.time(400)])
    #expect(plan.ranked(["a","b","c","d","e"]) == ["c","e","b"])
    #expect(plan.ranked(["a"]).isEmpty)
    #expect(TravelPlan().ranked(["a","b","c","d"]) == ["a","b","c"])
  }
  @Test func sameDayBarrierOverridesAmenity() {
    let restricted = FinderStatus(kind:"restricted",label:"Check access",avoid:["Accessible"])
    #expect(!restricted.allows(["Accessible"]))
    #expect(restricted.allows(["Free"]))
    #expect(!FinderStatus(kind:"closed",label:"Closed",avoid:[]).allows([]))
  }
}
