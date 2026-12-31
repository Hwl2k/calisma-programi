import CoreLocation
import XCTest

/// Geçici: rota çizgisi trafiği örtmeden nasıl durmalı?
final class LabTests: XCTestCase {
    @MainActor
    func testStyles() throws {
        let variants: [(String, String, [String: String])] = [
            ("lab-01-boru", "dark", [:]),
            ("lab-02-duz", "dark", ["LAB_ROUTE": "0,0,0,1,12,normal;1,1,1,1,7,normal"]),
            ("lab-03-yalniz-ters", "dark", ["LAB_ROUTE": "1,1,1,1,16,difference"]),
            ("lab-04-overlay", "dark", ["LAB_ROUTE": "1,1,1,0.18,18,normal;1,1,1,1,14,overlay"]),
            ("lab-05-dodge", "dark", ["LAB_ROUTE": "1,1,1,0.18,18,normal;0.5,0.5,0.5,1,14,colorDodge"]),
            ("lab-06-ham", "dark", ["LAB_SHADE": "1,1,1,1,0,multiply"]),
            ("lab-07-koyu-ton", "dark", ["LAB_SHADE": "0.62,0.50,0.43,1,0,multiply"]),
            ("lab-08-beyaz-boru", "light", [:]),
            ("lab-09-beyaz-duz", "light", ["LAB_ROUTE": "1,1,1,1,12,normal;0,0,0,1,7,normal"])
        ]
        for (name, theme, environment) in variants {
            let app = XCUIApplication()
            XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 41.0790, longitude: 29.0110))
            let file = FileManager.default.temporaryDirectory.appending(path: "places-lab.json")
            try Data(#"{"work": {"id": "is", "name": "Beşiktaş", "address": "Beşiktaş, İstanbul", "coordinate": {"latitude": 41.0422, "longitude": 29.0083}}, "favorites": [], "recents": []}"#.utf8).write(to: file)
            app.launchEnvironment = environment.merging(["PLACES": file.path()]) { a, _ in a }
            app.launchArguments = ["-theme", theme]
            app.launch()
            let proceed = app.buttons["location-continue"]
            if proceed.waitForExistence(timeout: 4) {
                proceed.tap()
                let alert = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch
                if alert.waitForExistence(timeout: 8) { alert.buttons.element(boundBy: 1).tap() }
            }
            guard app.buttons["work"].waitForExistence(timeout: 10) else { continue }
            app.buttons["work"].tap()
            guard app.buttons["route-fastest"].waitForExistence(timeout: 30) else { continue }
            Thread.sleep(forTimeInterval: 4)
            shoot(name)
            app.buttons["preview"].tap()
            Thread.sleep(forTimeInterval: 10)
            shoot(name + "-yakin")
            app.terminate()
        }
    }

    @MainActor
    private func shoot(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}
