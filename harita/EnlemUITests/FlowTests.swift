import CoreLocation
import MapKit
import XCTest

/// Uygulamayı gerçek harita, arama ve trafik servisleriyle baştan sona dolaşır.
/// Her durağın görüntüsü saklanır; mağaza görselleri de buradan çıkar.
final class FlowTests: XCTestCase {
    private static let levent = CLLocationCoordinate2D(latitude: 41.0790, longitude: 29.0110)
    private static let kadikoy = CLLocationCoordinate2D(latitude: 40.9903, longitude: 29.0290)

    override func setUp() {
        continueAfterFailure = false
    }

    /// Önce izin nedeni anlatılır; izin verilince harita bulunulan yere gider.
    @MainActor
    func testFirstLaunch() throws {
        let app = XCUIApplication()
        app.resetAuthorizationStatus(for: .location)
        stand(at: Self.levent)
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

        // Paneli yukarı çek: "Ne zaman çıkmalı?"
        let chart = app.descendants(matching: .any)["departures"].firstMatch
        XCTAssertTrue(chart.waitForExistence(timeout: 40))
        drag(app, from: 0.62, to: 0.08)
        pause(2)
        shoot("09-cikis-saati")
        drag(app, from: 0.12, to: 0.62)
        pause(2)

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
        let line = try await fastestRoute(from: Self.levent, to: Self.kadikoy)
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
        XCTAssertTrue(app.buttons["search"].waitForExistence(timeout: 10))
    }

    /// Ayarlar, açık tema ve yasal metinler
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
        app.navigationBars.buttons.firstMatch.tap()
        app.buttons["privacy"].tap()
        pause(1)
        shoot("19-gizlilik")
        app.navigationBars.buttons.firstMatch.tap()
        app.buttons["settings-done"].tap()
        pause(6)
        shoot("20-ana-beyaz")
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        pause(4)
        shoot("21-rota-beyaz")
    }

    /// İngilizce ve mil: metinler sığıyor mu?
    @MainActor
    func testEnglish() throws {
        let app = try launch(arguments: ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"])
        pause(6)
        shoot("22-ana-ingilizce")
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        pause(4)
        shoot("23-rota-ingilizce")
        app.buttons["preview"].tap()
        pause(12)
        shoot("24-navigasyon-ingilizce")
    }

    // MARK: Yardımcılar

    @MainActor
    private func launch(arguments: [String] = []) throws -> XCUIApplication {
        let app = XCUIApplication()
        stand(at: Self.levent)
        try open(app, places: Self.places, arguments: arguments)
        let proceed = app.buttons["location-continue"]
        if proceed.waitForExistence(timeout: 6) {
            proceed.tap()
            let alert = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch
            if alert.waitForExistence(timeout: 8) { alert.buttons.element(boundBy: 1).tap() }
        }
        XCTAssertTrue(app.buttons["search"].waitForExistence(timeout: 20))
        return app
    }

    @MainActor
    private func open(_ app: XCUIApplication, places: String, arguments: [String] = []) throws {
        let file = FileManager.default.temporaryDirectory.appending(path: "places-\(UUID().uuidString).json")
        try Data(places.utf8).write(to: file)
        app.launchEnvironment["PLACES"] = file.path()
        app.launchArguments = ["-theme", "dark"] + arguments
        app.launch()
    }

    @MainActor
    private func stand(at point: CLLocationCoordinate2D, speed: Double = 0, course: Double = 0) {
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(
            coordinate: point, altitude: 90, horizontalAccuracy: 5, verticalAccuracy: 5,
            course: course, speed: speed, timestamp: .now
        ))
    }

    @MainActor
    private func drive(along line: MKPolyline, from start: Double, to end: Double, speed: Double) {
        for distance in stride(from: start, through: end, by: speed) {
            let here = point(on: line, at: distance), next = point(on: line, at: distance + 15)
            let dx = (next.longitude - here.longitude) * cos(here.latitude * .pi / 180), dy = next.latitude - here.latitude
            let course = (atan2(dx, dy) * 180 / .pi + 360).truncatingRemainder(dividingBy: 360)
            stand(at: here, speed: speed, course: course)
            pause(0.95)
        }
    }

    private func point(on line: MKPolyline, at distance: Double) -> CLLocationCoordinate2D {
        let points = UnsafeBufferPointer(start: line.points(), count: line.pointCount)
        var rest = distance
        for i in 1..<points.count {
            let span = points[i - 1].distance(to: points[i])
            if rest <= span, span > 0 {
                let t = rest / span
                return MKMapPoint(
                    x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
                    y: points[i - 1].y + (points[i].y - points[i - 1].y) * t
                ).coordinate
            }
            rest -= span
        }
        return points[points.count - 1].coordinate
    }

    @MainActor
    private func fastestRoute(from: CLLocationCoordinate2D, to: CLLocationCoordinate2D) async throws -> MKPolyline {
        let request = MKDirections.Request()
        request.source = MKMapItem(placemark: MKPlacemark(coordinate: from))
        request.destination = MKMapItem(placemark: MKPlacemark(coordinate: to))
        request.transportType = .automobile
        request.requestsAlternateRoutes = true
        let routes = try await MKDirections(request: request).calculate().routes
        return try XCTUnwrap(routes.min { $0.expectedTravelTime < $1.expectedTravelTime }).polyline
    }

    /// Panelde parmak hareketi; değerler ekran yüksekliğinin payıdır.
    @MainActor
    private func drag(_ app: XCUIApplication, from start: Double, to end: Double) {
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: start))
            .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: end)))
    }

    private func pause(_ seconds: TimeInterval) {
        Thread.sleep(forTimeInterval: seconds)
    }

    @MainActor
    private func shoot(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }

    private static let places = """
    {
      "home": {"id": "ev", "name": "Moda", "address": "Moda Cd., Kadıköy, İstanbul", "coordinate": {"latitude": 40.9829, "longitude": 29.0256}},
      "work": {"id": "is", "name": "Kadıköy", "address": "Kadıköy, İstanbul", "coordinate": {"latitude": 40.9903, "longitude": 29.0290}},
      "favorites": [
        {"id": "kiz", "name": "Kız Kulesi", "address": "Salacak, Üsküdar, İstanbul", "coordinate": {"latitude": 41.0211, "longitude": 29.0041}}
      ],
      "recents": [
        {"id": "galata", "name": "Galata Kulesi", "address": "Bereketzade, Beyoğlu, İstanbul", "coordinate": {"latitude": 41.0256, "longitude": 28.9742}},
        {"id": "sabiha", "name": "Sabiha Gökçen Havalimanı", "address": "Pendik, İstanbul", "coordinate": {"latitude": 40.9053, "longitude": 29.3115}}
      ]
    }
    """
}
