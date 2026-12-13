import XCTest

final class PEEVUEUITests: XCTestCase {
  @MainActor func testBrowseAndOpenReviewWithoutSending() throws {
    continueAfterFailure = false
    let app = XCUIApplication()
    app.launch()
    let review = app.buttons["Review"]
    XCTAssertTrue(review.waitForExistence(timeout: 30))
    XCTAssertTrue(app.buttons["Take a photo"].exists)
    app.buttons["Map"].tap()
    XCTAssertTrue(app.buttons["List"].waitForExistence(timeout: 5))
    app.buttons["List"].tap()
    review.tap()
    XCTAssertTrue(app.navigationBars["New review"].waitForExistence(timeout: 5))
    XCTAssertTrue(app.buttons["Camera"].exists)
    let snapshot = XCTAttachment(screenshot: app.screenshot())
    snapshot.name = "Review form"
    snapshot.lifetime = .keepAlways
    add(snapshot)
    app.buttons["Cancel"].tap()
    app.buttons["Discard review"].tap()
    XCTAssertTrue(review.waitForExistence(timeout: 5))
  }
}
