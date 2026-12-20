import Testing
@testable import PEEVUE

struct FinderTests {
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
