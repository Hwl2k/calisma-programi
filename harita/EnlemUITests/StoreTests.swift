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
        var app = try launch(in: city, theme: "dark", arguments: arguments)
        showCity(app)
        shoot(prefix + "-1-harita")

        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        pause(4)
        shoot(prefix + "-2-rota")

        app.buttons["preview"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["turn-banner"].firstMatch.waitForExistence(timeout: 10))
        for index in 1...4 {
            pause(9)
            shoot(prefix + "-4-navigasyon-\(index)")
        }
        app.terminate()

        app = try launch(in: city, theme: "dark", arguments: arguments)
        app.buttons["search"].tap()
        XCTAssertTrue(app.buttons["category-coffee"].waitForExistence(timeout: 10))
        app.buttons["category-coffee"].tap()
        let found = app.buttons["result-0"].waitForExistence(timeout: 20)
        if !found { shoot(prefix + "-5-sonuc-yok") }
        XCTAssertTrue(found)
        pause(6)
        shoot(prefix + "-5-yakinda")
        app.terminate()

        app = try launch(in: city, theme: "light", arguments: arguments)
        showCity(app)
        shoot(prefix + "-6-beyaz")
    }

    /// Haritayı şehrin sokakları görünecek kadar uzaklaştırır.
    @MainActor
    private func showCity(_ app: XCUIApplication) {
        pause(4)
        for _ in 0..<2 {
            map(in: app).pinch(withScale: 0.4, velocity: -2)
            pause(1)
        }
        pause(7)
    }
}
