import CoreLocation
import MapKit
import XCTest

/// Uygulamayı gerçek harita, arama ve trafik servisleriyle baştan sona dolaşır.
/// Her durağın görüntüsü saklanır.
final class FlowTests: AppTestCase {
    private static let kadikoy = CLLocationCoordinate2D(latitude: 40.9903, longitude: 29.0290)

    /// Önce izin nedeni anlatılır; izin verilince harita bulunulan yere gider.
    @MainActor
    func testFirstLaunch() throws {
        let app = XCUIApplication()
        app.resetAuthorizationStatus(for: .location)
        stand(at: City.istanbul.start)
        try open(app, places: "{\"favorites\": [], \"recents\": []}")

        let proceed = app.buttons["location-continue"]
        XCTAssertTrue(proceed.waitForExistence(timeout: 20))
        pause(8)
        shoot("01-ilk-acilis")
        proceed.tap()
        let alert = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 10))
        shoot("02-konum-izni")
        alert.buttons.element(boundBy: 1).tap()
        XCTAssertTrue(app.buttons["home"].waitForExistence(timeout: 10))
        pause(8)
        shoot("03-izin-verildi")
    }

    /// Arama → yer → rota → çıkış saati → önizleme → geri
    @MainActor
    func testJourney() throws {
        let app = try launch()
        pause(8)
        shoot("04-ana")

        app.buttons["search"].tap()
        let field = app.textFields["search-field"]
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        field.typeText("Kadıköy İskelesi")
        let suggestion = app.buttons["suggestion-0"]
        XCTAssertTrue(suggestion.waitForExistence(timeout: 20))
        pause(2)
        shoot("05-arama")
        suggestion.tap()

        let directions = app.buttons["directions"]
        if !directions.waitForExistence(timeout: 12) {
            shoot("06-sonuclar")
            app.buttons["result-0"].tap()
        }
        XCTAssertTrue(directions.waitForExistence(timeout: 12))
        pause(6)
        shoot("07-yer")
        directions.tap()

        let fastest = app.buttons["route-fastest"]
        XCTAssertTrue(fastest.waitForExistence(timeout: 30))
        pause(5)
        shoot("08-rota")

        // Paneli indir, haritayı yakınlaştır: süre balonları görünen yola taşınır.
        let chart = app.descendants(matching: .any)["departures"].firstMatch
        XCTAssertTrue(chart.waitForExistence(timeout: 40))
        drag(app, from: 0.5, to: 0.85)
        app.maps.firstMatch.pinch(withScale: 2.2, velocity: 1.5)
        pause(4)
        shoot("08b-rota-yakin")

        // Paneli yukarı çek: "Ne zaman çıkmalı?"
        drag(app, from: 0.79, to: 0.08)
        pause(2)
        shoot("09-cikis-saati")

        // Apple üç rota verince grafik küçük ekranda altta kalır.
        for _ in 0..<3 where chart.frame.maxY > app.frame.height * 0.86 {
            drag(app, from: 0.7, to: 0.4)
            pause(1)
        }
        // Grafikte parmak gezdirince seçilen saatin varışı yazılır.
        chart.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.7))
            .press(forDuration: 0.1, thenDragTo: chart.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.7)))
        XCTAssertTrue(chart.staticTexts.matching(NSPredicate(format: "label CONTAINS 'varış'")).firstMatch.waitForExistence(timeout: 3))

        // Panel düğmenin üstünden tutulup indirilir; düğme basılmış sayılmamalı.
        let origin = app.buttons["origin"], top = origin.frame.midY / app.frame.height
        drag(app, from: top, to: top + 0.5)
        pause(2)
        XCTAssertGreaterThan(origin.frame.midY / app.frame.height, top + 0.2, "Panel inmedi")

        app.buttons["preview"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["turn-banner"].firstMatch.waitForExistence(timeout: 10))
        pause(14)
        shoot("10-navigasyon")
        pause(16)
        shoot("11-navigasyon-ileri")
        drag(app, from: 0.93, to: 0.5)
        pause(2)
        shoot("12-adimlar")
        app.buttons["end"].tap()
        XCTAssertTrue(fastest.waitForExistence(timeout: 10))
    }

    /// Gerçek navigasyon: konum rota boyunca saniyede bir ilerler, sonra araç yoldan çıkar.
    @MainActor
    func testDrive() async throws {
        // iOS 18 simülatörü konumu yalnızca dinlemeye başlarken verir, sonraki değişiklikleri hiçbir uygulamaya
        // iletmez (CLLocationUpdate.liveUpdates ile de denendi). O sürümde navigasyon ekranını testJourney önizlemeyle dolaşır.
        try XCTSkipIf(ProcessInfo.processInfo.operatingSystemVersion.majorVersion < 26, "iOS 18 simülatörü hareketli konum vermiyor")
        let line = try await fastestRoute(from: City.istanbul.start, to: Self.kadikoy)
        let app = try launch()
        XCTAssertTrue(app.buttons["work"].waitForExistence(timeout: 10))
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        app.buttons["start"].tap()
        let banner = app.descendants(matching: .any)["turn-banner"].firstMatch
        XCTAssertTrue(banner.waitForExistence(timeout: 15))

        let before = banner.label
        drive(along: line, from: 0, to: 420, speed: 12)
        shoot("13-suruste")
        XCTAssertNotEqual(banner.label, before, "Araç ilerledi ama dönüş kartı değişmedi")
        drive(along: line, from: 420, to: 900, speed: 12)
        pause(5)
        shoot("14-suruste-ileri")

        // Rotadan 250 metre uzaklaş: birkaç saniye içinde yeni rota bulunmalı.
        let turn = point(on: line, at: 900)
        for step in 0..<14 {
            stand(at: CLLocationCoordinate2D(latitude: turn.latitude + 0.0018, longitude: turn.longitude - 0.0010 - Double(step) * 0.00012), speed: 10, course: 270)
            pause(1)
        }
        shoot("15-yeni-rota")
        XCTAssertTrue(banner.waitForExistence(timeout: 20), "Yeni rota bulunamadı")
        app.buttons["end"].tap()

        // Gerçek yolculuk özetlenir ve ana ekrandaki geçmişe eklenir.
        let done = app.buttons["summary-done"]
        XCTAssertTrue(done.waitForExistence(timeout: 10), "Yolculuk özeti açılmadı")
        pause(2)
        shoot("29-ozet")
        done.tap()
        XCTAssertTrue(app.buttons["search"].waitForExistence(timeout: 10))
        drag(app, from: 0.8, to: 0.1)
        pause(1)
        drag(app, from: 0.8, to: 0.2)
        pause(2)
        shoot("30-yolculuklar")
    }

    /// Haritanın kendisi: uydu, üç boyut, basılı tutunca işaret, simgeye dokununca yer kartı
    @MainActor
    func testMap() throws {
        let app = try launch()
        let satellite = app.buttons["Uydu görünümü"], tilt = app.buttons["3B görünüm"]
        satellite.tap()
        pause(6)
        shoot("25-uydu")
        satellite.tap()
        tilt.tap()
        pause(6)
        shoot("26-uc-boyut")
        tilt.tap()
        pause(3)

        let directions = app.buttons["directions"]
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.35, dy: 0.4)).press(forDuration: 1)
        XCTAssertTrue(directions.waitForExistence(timeout: 15), "Basılı tutunca yer kartı açılmadı")
        pause(4)
        shoot("27-isaret")
        app.buttons["close"].tap()
        pause(2)

        // Haritanın kendi simgeleri ekran okuyucuya bildirdiği öğelerden bulunur.
        func parts(of element: any XCUIElementSnapshot) -> [any XCUIElementSnapshot] {
            element.children + element.children.flatMap { parts(of: $0) }
        }
        let area = CGRect(x: 20, y: 130, width: app.frame.width - 120, height: app.frame.height * 0.42)
        let icons = parts(of: try app.maps.firstMatch.snapshot()).filter {
            !$0.label.isEmpty && $0.frame.height < 90 && area.contains(CGPoint(x: $0.frame.midX, y: $0.frame.midY))
        }
        note("harita-ogeleri", icons.map { "\($0.elementType.rawValue) \($0.label) \($0.frame)" })
        for icon in icons.prefix(10) where !directions.exists {
            app.coordinate(withNormalizedOffset: .zero)
                .withOffset(CGVector(dx: icon.frame.midX, dy: icon.frame.midY)).tap()
            _ = directions.waitForExistence(timeout: 4)
        }
        shoot("28-simge")
        XCTAssertTrue(directions.exists, "Haritadaki simgeye dokununca yer kartı açılmadı")
    }

    /// Ayarlar, beyaz tema ve yasal metinler
    @MainActor
    func testSettings() throws {
        let app = try launch()
        app.buttons["settings"].tap()
        XCTAssertTrue(app.buttons["theme-light"].waitForExistence(timeout: 10))
        pause(1)
        shoot("16-ayarlar")
        app.buttons["theme-light"].tap()
        pause(1)
        shoot("17-ayarlar-beyaz")
        app.buttons["terms"].tap()
        pause(1)
        shoot("18-kosullar")
        goBack(in: app)
        app.buttons["privacy"].tap()
        pause(1)
        shoot("19-gizlilik")
        goBack(in: app)
        app.buttons["settings-done"].tap()
        pause(6)
        shoot("20-ana-beyaz")
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        pause(4)
        shoot("21-rota-beyaz")
    }
}
