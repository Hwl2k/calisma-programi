import CoreLocation
import XCTest

/// Testlerin başladığı şehir: konum ve kayıtlı yerler
struct City {
    let start: CLLocationCoordinate2D
    let places: String

    static let istanbul = City(
        start: CLLocationCoordinate2D(latitude: 41.0790, longitude: 29.0110),
        places: """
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
    )

    static let newYork = City(
        start: CLLocationCoordinate2D(latitude: 40.7549, longitude: -73.9840),
        places: """
        {
          "home": {"id": "home", "name": "Park Slope", "address": "7th Ave, Brooklyn, NY", "coordinate": {"latitude": 40.6710, "longitude": -73.9780}},
          "work": {"id": "work", "name": "Downtown", "address": "Fulton St, New York, NY", "coordinate": {"latitude": 40.7100, "longitude": -74.0080}},
          "favorites": [
            {"id": "park", "name": "Central Park", "address": "New York, NY", "coordinate": {"latitude": 40.7712, "longitude": -73.9742}}
          ],
          "recents": [
            {"id": "bridge", "name": "Brooklyn Bridge Park", "address": "Brooklyn, NY", "coordinate": {"latitude": 40.7003, "longitude": -73.9967}},
            {"id": "jfk", "name": "JFK Airport", "address": "Queens, NY", "coordinate": {"latitude": 40.6446, "longitude": -73.7824}}
          ]
        }
        """
    )
}

/// Arayüz testlerinin ortak adımları.
class AppTestCase: XCTestCase {
    /// Görünüm komut satırından değiştirilebilir: TEST_RUNNER_THEME=light
    static let theme = ProcessInfo.processInfo.environment["THEME"] ?? "dark"

    override func setUp() {
        continueAfterFailure = false
    }

    @MainActor
    func launch(
        in city: City = .istanbul, reports: String? = nil, theme: String = AppTestCase.theme, arguments: [String] = [], environment: [String: String] = [:]
    ) throws -> XCUIApplication {
        let app = XCUIApplication()
        stand(at: city.start)
        try open(app, places: city.places, reports: reports, theme: theme, arguments: arguments, environment: environment)
        XCTAssertTrue(app.buttons["search"].waitForExistence(timeout: 30))
        let proceed = app.buttons["location-continue"]
        if proceed.exists {
            proceed.tap()
            let alert = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch
            if alert.waitForExistence(timeout: 8) { alert.buttons.element(boundBy: 1).tap() }
        }
        XCTAssertTrue(app.buttons["work"].waitForExistence(timeout: 20))
        return app
    }

    @MainActor
    func open(
        _ app: XCUIApplication, places: String, reports: String? = nil, theme: String = AppTestCase.theme, arguments: [String] = [], environment: [String: String] = [:]
    ) throws {
        let file = FileManager.default.temporaryDirectory.appending(path: "places-\(UUID().uuidString).json")
        try Data(places.utf8).write(to: file)
        if let reports {
            try Data(reports.utf8).write(to: file.deletingPathExtension().appendingPathExtension("reports.json"))
        }
        app.launchEnvironment = environment
        app.launchEnvironment["PLACES"] = file.path()
        app.launchArguments = ["-theme", theme] + arguments
        app.launch()
    }

    @MainActor
    func stand(at point: CLLocationCoordinate2D, speed: Double = 0, course: Double = 0) {
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(
            coordinate: point, altitude: 90, horizontalAccuracy: 5, verticalAccuracy: 5,
            course: course, speed: speed, timestamp: .now
        ))
    }

    @MainActor
    func drive(along line: [CLLocationCoordinate2D], from start: Double, to end: Double, speed: Double) {
        for distance in stride(from: start, through: end, by: speed) {
            let here = point(on: line, at: distance), next = point(on: line, at: distance + 15)
            let dx = (next.longitude - here.longitude) * cos(here.latitude * .pi / 180), dy = next.latitude - here.latitude
            let course = (atan2(dx, dy) * 180 / .pi + 360).truncatingRemainder(dividingBy: 360)
            stand(at: here, speed: speed, course: course)
            pause(0.95)
        }
    }

    func point(on line: [CLLocationCoordinate2D], at distance: Double) -> CLLocationCoordinate2D {
        var rest = distance
        for (a, b) in zip(line, line.dropFirst()) {
            let span = CLLocation(latitude: a.latitude, longitude: a.longitude).distance(from: CLLocation(latitude: b.latitude, longitude: b.longitude))
            if rest <= span, span > 0 {
                let t = rest / span
                return CLLocationCoordinate2D(
                    latitude: a.latitude + (b.latitude - a.latitude) * t, longitude: a.longitude + (b.longitude - a.longitude) * t
                )
            }
            rest -= span
        }
        return line[line.count - 1]
    }

    /// Uygulamanın kullandığı rota servisinden en hızlı yolun çizgisi
    func fastestRoute(from a: CLLocationCoordinate2D, to b: CLLocationCoordinate2D) async throws -> [CLLocationCoordinate2D] {
        struct Answer: Decodable {
            struct Route: Decodable {
                struct Line: Decodable { let coordinates: [[Double]] }
                let duration: Double
                let geometry: Line
            }
            let routes: [Route]
        }
        let link = "https://routing.openstreetmap.de/routed-car/route/v1/driving/\(a.longitude),\(a.latitude);\(b.longitude),\(b.latitude)"
            + "?overview=full&geometries=geojson&steps=true&alternatives=true"
        let (data, _) = try await URLSession.shared.data(from: XCTUnwrap(URL(string: link)))
        let best = try XCTUnwrap(JSONDecoder().decode(Answer.self, from: data).routes.min { $0.duration < $1.duration })
        return best.geometry.coordinates.map { CLLocationCoordinate2D(latitude: $0[1], longitude: $0[0]) }
    }

    /// "Yola çıkmak için kaydır"
    @MainActor
    func slideToStart(_ app: XCUIApplication) {
        let slider = app.buttons["start"]
        XCTAssertTrue(slider.waitForExistence(timeout: 10))
        slider.coordinate(withNormalizedOffset: CGVector(dx: 0.1, dy: 0.5))
            .press(forDuration: 0.1, thenDragTo: slider.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 0.5)))
    }

    /// Navigasyonu ayar sayfasındaki düğmeyle bitirir.
    @MainActor
    func endTrip(_ app: XCUIApplication) {
        app.buttons["options"].tap()
        let end = app.buttons["end"]
        XCTAssertTrue(end.waitForExistence(timeout: 5))
        pause(1)
        end.tap()
    }

    @MainActor
    func map(in app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any)["map"].firstMatch
    }

    /// Panelde parmak hareketi; değerler ekran yüksekliğinin payıdır.
    @MainActor
    func drag(_ app: XCUIApplication, from start: Double, to end: Double) {
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: start))
            .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: end)))
    }

    /// Geri düğmesi üst çubuktadır; katlanır iPhone'da ekranın kenarına taşınır.
    @MainActor
    func goBack(in app: XCUIApplication) {
        let bar = app.navigationBars.buttons.firstMatch
        let edge = app.buttons.matching(NSPredicate(format: "identifier == 'BackButton' OR label == 'Geri'")).firstMatch
        (bar.exists ? bar : edge).tap()
    }

    func pause(_ seconds: TimeInterval) {
        Thread.sleep(forTimeInterval: seconds)
    }

    /// Metin eki; sunucuda günlüğe yazılır.
    func note(_ name: String, _ lines: [String]) {
        let note = XCTAttachment(string: lines.joined(separator: "\n"))
        note.name = name
        note.lifetime = .keepAlways
        add(note)
    }

    @MainActor
    func shoot(_ name: String) {
        let shot = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}
