import CoreLocation
import XCTest

/// Geçici: rota çizgisi trafiği örtmeden nasıl durmalı?
final class LabTests: XCTestCase {
    @MainActor
    func testStyles() throws {
        let variants: [(String, String, [String: String])] = [
            ("lab-1-duz", "dark", [:]),
            ("lab-2-yarisaydam", "dark", ["LAB_CASING": "0,0,0,0,1,normal", "LAB_LINE": "1,1,1,0.45,16,normal"]),
            ("lab-3-overlay", "dark", ["LAB_CASING": "1,1,1,0.18,18,normal", "LAB_LINE": "1,1,1,1,14,overlay"]),
            ("lab-4-pluslighter", "dark", ["LAB_CASING": "0,0,0,0,1,normal", "LAB_LINE": "0.34,0.34,0.36,1,15,plusLighter"]),
            ("lab-5-dodge", "dark", ["LAB_CASING": "1,1,1,0.18,18,normal", "LAB_LINE": "0.55,0.55,0.55,1,14,colorDodge"]),
            ("lab-6-ham", "dark", ["LAB_SHADE": "1,1,1,1,0,multiply"]),
            ("lab-7-overlay-ton", "dark", ["LAB_SHADE": "0.36,0.29,0.25,1,0,overlay", "LAB_CASING": "1,1,1,0.18,18,normal", "LAB_LINE": "1,1,1,1,14,overlay"]),
            ("lab-8-beyaz-duz", "light", [:]),
            ("lab-9-beyaz-yarisaydam", "light", ["LAB_CASING": "0,0,0,0,1,normal", "LAB_LINE": "0,0,0,0.38,16,normal"]),
            ("lab-10-beyaz-multiply", "light", ["LAB_CASING": "0,0,0,0,1,normal", "LAB_LINE": "0.5,0.5,0.52,1,15,multiply"])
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
