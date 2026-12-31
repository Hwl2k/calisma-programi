import MapKit
import XCTest

/// Gerçek servislerle ilk deneme: harita görünümleri ve trafiğe göre süre tahminleri.
final class ProbeTests: XCTestCase {
    @MainActor
    func testMapVariants() throws {
        for variant in ["dark-muted", "dark-default", "light-muted", "dark-muted-3d", "dark-muted-route", "dark-muted-route-solid"] {
            let app = XCUIApplication()
            app.launchEnvironment["VARIANT"] = variant
            app.launch()
            Thread.sleep(forTimeInterval: 14)
            let shot = XCTAttachment(screenshot: app.screenshot())
            shot.name = variant
            shot.lifetime = .keepAlways
            add(shot)
            app.terminate()
        }
    }

    @MainActor
    func testTravelTimesByDeparture() async throws {
        let from = CLLocationCoordinate2D(latitude: 41.0790, longitude: 29.0110)
        let to = CLLocationCoordinate2D(latitude: 40.9903, longitude: 29.0290)
        func request(_ date: Date?) -> MKDirections.Request {
            let r = MKDirections.Request()
            r.source = MKMapItem(placemark: MKPlacemark(coordinate: from))
            r.destination = MKMapItem(placemark: MKPlacemark(coordinate: to))
            r.transportType = .automobile
            r.departureDate = date
            return r
        }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Istanbul")!
        let now = Date()
        var slots: [(String, Date?)] = [("simdi(nil)", nil)]
        for h in [1, 2, 3, 6, 9, 12] { slots.append(("+\(h)sa", now.addingTimeInterval(Double(h) * 3600))) }
        for (name, weekday, hour, minute) in [("pzt 04:00", 2, 4, 0), ("pzt 08:30", 2, 8, 30), ("pzt 13:00", 2, 13, 0), ("pzt 18:15", 2, 18, 15)] {
            let d = calendar.nextDate(after: now, matching: DateComponents(hour: hour, minute: minute, weekday: weekday), matchingPolicy: .nextTime)
            slots.append((name, d))
        }
        for (name, date) in slots {
            do {
                let eta = try await MKDirections(request: request(date)).calculateETA()
                print("PROBE eta \(name): \(Int(eta.expectedTravelTime / 60)) dk, \(Int(eta.distance)) m, cikis \(eta.expectedDepartureDate)")
            } catch {
                print("PROBE eta \(name): HATA \(error)")
            }
        }
        let r = request(nil)
        r.requestsAlternateRoutes = true
        let response = try await MKDirections(request: r).calculate()
        for route in response.routes {
            print("PROBE rota '\(route.name)' \(Int(route.expectedTravelTime / 60)) dk \(Int(route.distance)) m ucretli=\(route.hasTolls) otoyol=\(route.hasHighways) nokta=\(route.polyline.pointCount) uyari=\(route.advisoryNotices)")
        }
        for step in response.routes.first?.steps ?? [] {
            print("PROBE adim \(Int(step.distance)) m '\(step.instructions)' uyari=\(step.notice ?? "-") nokta=\(step.polyline.pointCount)")
        }
    }
}
