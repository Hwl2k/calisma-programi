import XCTest

/// App Store görsellerinin ham ekranları: aynı altı durak, Türkçe ve İngilizce.
/// İngilizcede metinlerin ve milin sığdığı da burada görülür.
final class StoreTests: AppTestCase {
    @MainActor
    func testTurkish() throws {
        try tour(.istanbul, prefix: "magaza-tr", arguments: ["-AppleLanguages", "(tr)", "-AppleLocale", "tr_TR"])
    }

    @MainActor
    func testEnglish() throws {
        try tour(.newYork, prefix: "magaza-en", arguments: ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"])
    }

    @MainActor
    private func tour(_ city: City, prefix: String, arguments: [String]) throws {
        var app = try launch(in: city, theme: "light", arguments: arguments)
        showCity(app)
        shoot(prefix + "-1-trafik")

        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        let chart = app.descendants(matching: .any)["departures"].firstMatch
        XCTAssertTrue(chart.waitForExistence(timeout: 40))
        pause(4)
        shoot(prefix + "-2-rota")

        drag(app, from: 0.62, to: 0.08)
        pause(2)
        shoot(prefix + "-3-cikis-saati")
        drag(app, from: 0.12, to: 0.62)
        pause(1)

        app.buttons["preview"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["turn-banner"].firstMatch.waitForExistence(timeout: 10))
        for index in 1...4 {
            pause(9)
            shoot(prefix + "-4-navigasyon-\(index)")
        }
        app.terminate()

        app = try launch(in: city, theme: "light", arguments: arguments)
        app.buttons["search"].tap()
        XCTAssertTrue(app.buttons["category-coffee"].waitForExistence(timeout: 10))
        app.buttons["category-coffee"].tap()
        let found = app.buttons["result-0"].waitForExistence(timeout: 20)
        if !found { shoot(prefix + "-5-sonuc-yok") }
        XCTAssertTrue(found)
        pause(6)
        shoot(prefix + "-5-yakinda")
        app.terminate()

        app = try launch(in: city, theme: "dark", arguments: arguments)
        showCity(app)
        shoot(prefix + "-6-koyu")
    }

    /// Haritayı şehrin trafiği görünecek kadar uzaklaştırır.
    @MainActor
    private func showCity(_ app: XCUIApplication) {
        pause(4)
        for _ in 0..<2 {
            app.maps.firstMatch.pinch(withScale: 0.4, velocity: -2)
            pause(1)
        }
        pause(7)
    }
}
