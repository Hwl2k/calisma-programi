import XCTest

/// Büyük yazı ve Apple'ın erişilebilirlik denetimi: karşıtlık, dokunma alanı, etiketler, kesilen metin.
final class AccessibilityTests: AppTestCase {
    @MainActor
    func testLargeText() throws {
        let app = try launch(arguments: ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityM"])
        pause(6)
        shoot("22-buyuk-yazi-ana")
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        pause(3)
        shoot("23-buyuk-yazi-rota")
        app.buttons["close"].tap()
        drag(app, from: 0.85, to: 0.1)
        pause(2)
        shoot("24-buyuk-yazi-panel")
    }

    @MainActor
    func testAudit() throws {
        let app = try launch()
        var found: [String] = []
        func audit(_ screen: String) throws {
            try app.performAccessibilityAudit { issue in
                let element = issue.element
                found.append("\(screen): \(issue.compactDescription) | \(element?.label ?? "-") | \(element?.identifier ?? "-") | \(element?.frame ?? .zero)")
                return true
            }
        }
        pause(4)
        try audit("ana")
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        pause(3)
        try audit("rota")
        app.buttons["close"].tap()
        app.buttons["settings"].tap()
        XCTAssertTrue(app.buttons["theme-light"].waitForExistence(timeout: 10))
        try audit("ayarlar")
        note("erisilebilirlik", found)
    }
}
