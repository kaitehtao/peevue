import XCTest

final class PEEVUEUITests: XCTestCase {
  @MainActor func testBrowseAndOpenReviewWithoutSending() throws {
    continueAfterFailure = false
    let app = XCUIApplication()
    app.launch()
    let review = app.buttons["Review"]
    XCTAssertTrue(review.waitForExistence(timeout: 30))
    XCTAssertTrue(app.buttons["Take a photo"].exists)
    func capture(_ name: String) {
      let shot = XCTAttachment(screenshot: app.screenshot())
      shot.name = name
      shot.lifetime = .keepAlways
      add(shot)
    }
    sleep(3)
    capture("Explore")
    app.buttons["Map"].tap()
    XCTAssertTrue(app.buttons["List"].waitForExistence(timeout: 5))
    sleep(3)
    capture("Map")
    app.buttons["List"].tap()
    let place = app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", "review"))
      .allElementsBoundByIndex.first { $0.label != "Review" }
    if let place, place.isHittable {
      place.tap()
      let save = app.buttons["Save favorite"]
      if save.waitForExistence(timeout: 4) {
        save.tap()
        XCTAssertTrue(app.buttons["Remove favorite"].waitForExistence(timeout: 4))
        sleep(2)
        capture("Details")
        app.buttons["Remove favorite"].tap()
      }
      app.navigationBars.buttons.element(boundBy: 0).tap()
    }
    app.buttons["Favorites"].tap()
    XCTAssertTrue(app.buttons["Show all"].waitForExistence(timeout: 5))
    app.buttons["Show all"].tap()
    review.tap()
    XCTAssertTrue(app.navigationBars["New review"].waitForExistence(timeout: 5))
    XCTAssertTrue(app.buttons["Camera"].exists)
    XCTAssertTrue(app.buttons["Find nearby businesses"].exists)
    let snapshot = XCTAttachment(screenshot: app.screenshot())
    snapshot.name = "Review form"
    snapshot.lifetime = .keepAlways
    add(snapshot)
    app.buttons["Cancel"].tap()
    app.buttons["Discard review"].tap()
    XCTAssertTrue(review.waitForExistence(timeout: 5))
  }
}
