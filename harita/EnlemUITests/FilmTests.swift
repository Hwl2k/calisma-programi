import XCTest

/// Tanıtım filmi: uygulamayı bir kullanıcı gibi, duraksayarak dolaşır. Ekranı iş akışı kaydeder.
final class FilmTests: AppTestCase {
    @MainActor
    func testFilm() throws {
        let app = try launch()
        let map = app.maps.firstMatch
        pause(6)
        cue("ana")
        pause(2)
        map.pinch(withScale: 0.45, velocity: -1.2)
        pause(4)
        map.swipeUp(velocity: 500)
        pause(3)

        cue("arama")
        app.buttons["search"].tap()
        let field = app.textFields["search-field"]
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        field.typeText("Kadıköy İskelesi")
        let suggestion = app.buttons["suggestion-0"]
        XCTAssertTrue(suggestion.waitForExistence(timeout: 20))
        pause(2)
        suggestion.tap()
        let directions = app.buttons["directions"]
        if !directions.waitForExistence(timeout: 12) { app.buttons["result-0"].tap() }
        XCTAssertTrue(directions.waitForExistence(timeout: 12))
        cue("yer")
        pause(4)

        directions.tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        cue("rota")
        XCTAssertTrue(app.descendants(matching: .any)["departures"].firstMatch.waitForExistence(timeout: 40))
        pause(3)
        let rival = app.buttons["route-alternative"].firstMatch
        if rival.exists, rival.isHittable {
            rival.tap()
            pause(2)
            app.buttons["route-fastest"].tap()
            pause(2)
        }
        drag(app, from: 0.62, to: 0.08)
        cue("saat")
        pause(3)
        drag(app, from: 0.12, to: 0.62)
        pause(1)

        app.buttons["preview"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["turn-banner"].firstMatch.waitForExistence(timeout: 10))
        cue("yol")
        pause(40)
        cue("son")
    }

    /// Kurguda kesilecek yerler: çalışmanın günlüğünde saatiyle durur.
    private func cue(_ name: String) {
        print("SAHNE \(name) \(Date.now.timeIntervalSince1970)")
    }
}
