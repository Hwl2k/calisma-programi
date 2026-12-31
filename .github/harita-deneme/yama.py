# Deneme yaması: sürüşte konumu kesen ayarı bulmak için seçenekler. Yalnızca sunucuda uygulanır.
def sub(path, *pairs):
    s = open(path).read()
    for a, b in pairs:
        assert s.count(a) == 1, (path, s.count(a), a[:100])
        s = s.replace(a, b)
    open(path, 'w').write(s)

sub('Enlem/Services/LocationService.swift',
('import CoreLocation\n', 'import CoreLocation\nimport os\n\nnonisolated let lab = Logger(subsystem: "Enlem", category: "lab")\n'),
('        guard let location = locations.last, location.horizontalAccuracy >= 0 else { return }\n',
 '''        if isNavigating { lab.notice("KONUM seçenek \\(self.variant, privacy: .public) \\(locations.last?.coordinate.latitude ?? 0, privacy: .public) hız \\(locations.last?.speed ?? -9)") }
        guard let location = locations.last, location.horizontalAccuracy >= 0 else { return }
'''),
('''        manager.activityType = navigating ? (driving ? .automotiveNavigation : .fitness) : .other
        manager.desiredAccuracy = navigating ? kCLLocationAccuracyBestForNavigation : kCLLocationAccuracyBest
        manager.distanceFilter = navigating ? kCLDistanceFilterNone : 5
        manager.pausesLocationUpdatesAutomatically = !navigating
        manager.allowsBackgroundLocationUpdates = navigating
        manager.showsBackgroundLocationIndicator = navigating
        start()
''', '''        lab.notice("GEZİNTİ \\(navigating) seçenek \\(self.variant, privacy: .public)")
        if variant == "yeniden" { manager.stopUpdatingLocation() }
        if variant != "etkinlik" { manager.activityType = navigating ? (driving ? .automotiveNavigation : .fitness) : .other }
        if variant != "hassasiyet" { manager.desiredAccuracy = navigating ? kCLLocationAccuracyBestForNavigation : kCLLocationAccuracyBest }
        if variant != "uzaklik" { manager.distanceFilter = navigating ? kCLDistanceFilterNone : 5 }
        if variant != "duraklama" { manager.pausesLocationUpdatesAutomatically = !navigating }
        if variant == "oturum" {
            session = navigating ? CLBackgroundActivitySession() : nil
        } else if variant != "arkaplan" {
            manager.allowsBackgroundLocationUpdates = navigating
            if variant != "gosterge" { manager.showsBackgroundLocationIndicator = navigating }
        }
        if variant == "canli", navigating {
            Task {
                do {
                    for try await update in CLLocationUpdate.liveUpdates(.automotiveNavigation) {
                        lab.notice("KONUM canlı \\(update.location?.coordinate.latitude ?? 0, privacy: .public)")
                        if !self.isNavigating { break }
                    }
                } catch { lab.notice("KONUM canlı hata") }
            }
        }
        start()
'''),
('    @ObservationIgnored private var isNavigating = false\n', '''    @ObservationIgnored private var isNavigating = false
    @ObservationIgnored private let variant = ProcessInfo.processInfo.environment["LAB_NAV"] ?? "aynen"
    @ObservationIgnored private var session: CLBackgroundActivitySession?
'''),
('    func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) {}\n',
 '''    func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) { lab.notice("KONUM HATA \\(error.localizedDescription, privacy: .public)") }
    func locationManagerDidPauseLocationUpdates(_ manager: CLLocationManager) { lab.notice("KONUM DURDU") }
'''),
)
open('EnlemUITests/LabTests.swift', 'w').write('''import CoreLocation
import XCTest

final class LabTests: AppTestCase {
    @MainActor
    func testLocation() throws {
        for variant in ["aynen", "arkaplan", "gosterge", "hassasiyet", "etkinlik", "duraklama", "uzaklik", "yeniden", "oturum", "canli"] {
            let app = try launch(environment: ["LAB_NAV": variant])
            app.buttons["work"].tap()
            guard app.buttons["route-fastest"].waitForExistence(timeout: 30) else { continue }
            app.buttons["start"].tap()
            _ = app.descendants(matching: .any)["turn-banner"].firstMatch.waitForExistence(timeout: 15)
            for step in 0..<8 {
                stand(at: CLLocationCoordinate2D(latitude: 41.0790 - Double(step) * 0.0001, longitude: 29.0110), speed: 12, course: 180)
                pause(0.8)
            }
            app.terminate()
        }
    }
}
''')
