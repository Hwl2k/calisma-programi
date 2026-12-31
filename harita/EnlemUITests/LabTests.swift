import XCTest

/// Geçici: haritanın tonu ve navigasyondaki binalar.
final class LabTests: AppTestCase {
    @MainActor
    func testTones() throws {
        let variants: [(String, String, String?)] = [
            ("lab-koyu-1-simdiki", "dark", nil),
            ("lab-koyu-2-gri", "dark", "0.5,0.5,0.5,0.75,saturation;0.72,0.72,0.74,1,multiply"),
            ("lab-koyu-3-tamgri", "dark", "0.5,0.5,0.5,1,saturation;0.62,0.62,0.64,1,multiply"),
            ("lab-koyu-4-tul", "dark", "0.10,0.105,0.115,0.45,normal"),
            ("lab-acik-1-simdiki", "light", nil),
            ("lab-acik-2-soluk", "light", "0.5,0.5,0.5,0.6,saturation"),
            ("lab-acik-3-gri", "light", "0.5,0.5,0.5,1,saturation"),
            ("lab-acik-4-tul", "light", "0.96,0.96,0.97,0.45,normal")
        ]
        for (name, theme, tint) in variants {
            let app = try launch(theme: theme, environment: tint.map { ["LAB_TINT": $0] } ?? [:])
            app.buttons["work"].tap()
            guard app.buttons["route-fastest"].waitForExistence(timeout: 30) else { continue }
            pause(5)
            shoot(name)
            app.terminate()
        }
    }

    @MainActor
    func testNavigation() throws {
        let variants: [(String, String, [String: String])] = [
            ("lab-nav-1-simdiki", "dark", [:]),
            ("lab-nav-2-ham", "dark", ["LAB_TINT": "1,1,1,0,normal"]),
            ("lab-nav-3-serin", "dark", ["LAB_TINT": "0.62,0.66,0.74,1,multiply"]),
            ("lab-nav-4-binasiz", "dark", ["LAB_BUILDINGS": "0"]),
            ("lab-nav-5-beyaz", "light", [:])
        ]
        for (name, theme, environment) in variants {
            let app = try launch(theme: theme, environment: environment)
            app.buttons["work"].tap()
            guard app.buttons["route-fastest"].waitForExistence(timeout: 30) else { continue }
            app.buttons["preview"].tap()
            guard app.descendants(matching: .any)["turn-banner"].firstMatch.waitForExistence(timeout: 15) else { continue }
            pause(20)
            shoot(name)
            app.terminate()
        }
    }
}
