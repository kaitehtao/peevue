import XCTest

final class PEEVUEUITests: XCTestCase {
  @MainActor func testBrowseAndOpenReviewWithoutSending() throws {
    continueAfterFailure = false
    let app = XCUIApplication()
    app.launch()
    let review = app.buttons["Review"]
    XCTAssertTrue(review.waitForExistence(timeout: 30))
    XCTAssertTrue(app.buttons["Profile"].exists)
    func capture(_ name: String) {
      let shot = XCTAttachment(screenshot: app.screenshot())
      shot.name = name
      shot.lifetime = .keepAlways
      add(shot)
    }
    sleep(3)
    capture("Explore")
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
    app.buttons["Saved"].tap()
    XCTAssertTrue(app.buttons["Explore"].waitForExistence(timeout: 5))
    app.buttons["Explore"].tap()
    review.tap()
    XCTAssertTrue(app.navigationBars["New review"].waitForExistence(timeout: 5))
    XCTAssertTrue(app.buttons["Camera"].exists)
    app.buttons["Continue to place"].tap()
    XCTAssertTrue(app.buttons["Find nearby facilities"].waitForExistence(timeout: 5))
    for _ in 0..<5 { if app.buttons["Confirm location"].isHittable { break }; app.swipeUp() }
    app.buttons["Confirm location"].tap()
    XCTAssertTrue(app.staticTexts["Step 3 of 3"].waitForExistence(timeout: 5))
    let snapshot = XCTAttachment(screenshot: app.screenshot())
    snapshot.name = "Review form"
    snapshot.lifetime = .keepAlways
    add(snapshot)
    app.buttons["Cancel"].tap()
    app.buttons["Discard review"].tap()
    XCTAssertTrue(review.waitForExistence(timeout: 5))
  }
}
