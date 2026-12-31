import XCTest

/// Geçici: rota çizgisi trafiği örtmeden nasıl durmalı?
final class LabTests: AppTestCase {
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
            let app = try launch(theme: theme, environment: environment)
            app.buttons["work"].tap()
            guard app.buttons["route-fastest"].waitForExistence(timeout: 30) else { continue }
            pause(4)
            shoot(name)
            app.buttons["preview"].tap()
            pause(10)
            shoot(name + "-yakin")
            app.terminate()
        }
    }
}
