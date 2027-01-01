import CoreLocation
import XCTest

/// Uygulamayı gerçek harita, arama ve rota servisleriyle baştan sona dolaşır.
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

    /// Arama → yer → rota → önizleme → geri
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

        map(in: app).pinch(withScale: 2, velocity: 1.5)
        pause(4)
        shoot("08b-rota-yakin")

        // Panel düğmenin üstünden tutulup indirilir; düğme basılmış sayılmamalı.
        let origin = app.buttons["origin"], top = origin.frame.midY / app.frame.height
        drag(app, from: top, to: min(0.95, top + 0.4))
        pause(2)
        XCTAssertGreaterThan(origin.frame.midY / app.frame.height, top + 0.1, "Panel inmedi")

        app.buttons["preview"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["turn-banner"].firstMatch.waitForExistence(timeout: 10))
        pause(14)
        shoot("10-navigasyon")
        app.buttons["steps"].tap()
        pause(2)
        shoot("12-adimlar")
        app.buttons["options"].tap()
        pause(2)
        shoot("12b-yolculuk-ayarlari")
        app.buttons["end"].tap()
        XCTAssertTrue(fastest.waitForExistence(timeout: 10))
    }

    /// Yaya, bisiklet ve toplu taşıma; seferin takibi
    @MainActor
    func testModes() throws {
        let app = try launch()
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        pause(4)
        shoot("31-yola-cikma")
        app.buttons["mode-walking"].tap()
        pause(6)
        shoot("32-yaya")
        app.buttons["mode-transit"].tap()
        let plan = app.buttons["plan-0"]
        let found = plan.waitForExistence(timeout: 30)
        pause(4)
        shoot("33-toplu-tasima")
        // İstanbul'un sefer saatleri serviste her zaman bulunmaz; o zaman nedeni yazılır.
        guard found else {
            return XCTAssertTrue(app.buttons["Yeniden dene"].exists, "Sefer yokken açıklama çıkmadı")
        }
        app.buttons["start"].tap()
        pause(5)
        shoot("34-sefer-takibi")
    }

    /// Önizlemede daha hızlı yol çağrısı
    @MainActor
    func testOffer() throws {
        let app = try launch(environment: ["OFFER": "1"])
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        app.buttons["preview"].tap()
        XCTAssertTrue(app.buttons["accept"].waitForExistence(timeout: 20), "Çağrı kartı açılmadı")
        pause(1)
        shoot("35-cagri")
        app.buttons["accept"].tap()
        pause(4)
        app.buttons["report"].tap()
        pause(2)
        shoot("36-yolda-ne-var")
        app.buttons["report-police"].tap()
        pause(2)
        shoot("37-isaretlendi")
    }

    /// Gerçek navigasyon: konum rota boyunca saniyede bir ilerler, sonra araç yoldan çıkar.
    @MainActor
    func testDrive() async throws {
        // iOS 18 simülatörü konumu yalnızca dinlemeye başlarken verir, sonraki değişiklikleri hiçbir uygulamaya
        // iletmez (CLLocationUpdate.liveUpdates ile de denendi). O sürümde navigasyon ekranını testJourney önizlemeyle dolaşır.
        try XCTSkipIf(ProcessInfo.processInfo.operatingSystemVersion.majorVersion < 26, "iOS 18 simülatörü hareketli konum vermiyor")
        let line = try await fastestRoute(from: City.istanbul.start, to: Self.kadikoy)
        // Yolun 1200. metresinde önceden işaretlenmiş bir kaza var.
        let spot = point(on: line, at: 1200)
        let app = try launch(reports: """
        {"reports": [{"id": "deneme", "kind": "crash", "isMine": true, "date": \(Date.now.timeIntervalSinceReferenceDate),
          "coordinate": {"latitude": \(spot.latitude), "longitude": \(spot.longitude)}}]}
        """)
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        slideToStart(app)
        let banner = app.descendants(matching: .any)["turn-banner"].firstMatch
        XCTAssertTrue(banner.waitForExistence(timeout: 15))

        let before = banner.label
        drive(along: line, from: 0, to: 420, speed: 12)
        shoot("13-suruste")
        XCTAssertNotEqual(banner.label, before, "Araç ilerledi ama dönüş kartı değişmedi")
        drive(along: line, from: 420, to: 860, speed: 12)
        XCTAssertTrue(app.descendants(matching: .any)["call-card"].firstMatch.waitForExistence(timeout: 5), "Kaza uyarısı çıkmadı")
        shoot("14-kaza")
        drive(along: line, from: 860, to: 900, speed: 12)

        // Rotadan 250 metre uzaklaş: birkaç saniye içinde yeni rota bulunmalı.
        let turn = point(on: line, at: 900)
        for step in 0..<14 {
            stand(at: CLLocationCoordinate2D(latitude: turn.latitude + 0.0018, longitude: turn.longitude - 0.0010 - Double(step) * 0.00012), speed: 10, course: 270)
            pause(1)
        }
        shoot("15-yeni-rota")
        XCTAssertTrue(banner.waitForExistence(timeout: 20), "Yeni rota bulunamadı")
        endTrip(app)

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

    /// Haritanın kendisi: üç boyut, basılı tutunca işaret, simgeye dokununca yer kartı, haritadan seçme
    @MainActor
    func testMap() throws {
        let app = try launch()
        let tilt = app.buttons["3B görünüm"]
        tilt.tap()
        map(in: app).pinch(withScale: 3, velocity: 2)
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

        // Haritanın simgeleri çizimin parçasıdır, tek tek bulunamaz: görünen bölge aralıklarla yoklanır.
        for spot in 0..<40 where !directions.exists {
            app.coordinate(withNormalizedOffset: CGVector(dx: 0.12 + Double(spot % 5) * 0.16, dy: 0.18 + Double(spot / 5) * 0.045)).tap()
            pause(0.4)
        }
        pause(3)
        shoot("28-simge")
        XCTAssertTrue(directions.exists, "Haritadaki simgeye dokununca yer kartı açılmadı")
        app.buttons["close"].tap()

        app.buttons["search"].tap()
        app.buttons["pick-on-map"].tap()
        let use = app.buttons["use-picked"]
        XCTAssertTrue(use.waitForExistence(timeout: 10))
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.7, dy: 0.5))
            .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.3)))
        pause(5)
        shoot("28b-haritadan-sec")
        use.tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30), "Seçilen noktaya rota çizilmedi")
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
        app.buttons["vehicle-red"].tap()
        app.buttons["route-orange"].tap()
        drag(app, from: 0.8, to: 0.15)
        pause(1)
        shoot("17b-ayarlar-alt")
        for _ in 0..<4 where !app.buttons["terms"].isHittable { drag(app, from: 0.8, to: 0.2) }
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
