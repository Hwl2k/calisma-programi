import CoreLocation
import MapKit
import XCTest

/// Geçici: Apple'ın gerçek otoyol çıkışları. Her çıkışın cümlesi, 200 metre öncesi ve 200 metre sonrası yazılır.
final class LabTests: AppTestCase {
    @MainActor
    func testExits() async throws {
        let pairs: [(String, Double, Double, Double, Double)] = [
            ("TR", 41.0790, 29.0110, 40.9053, 29.3115), ("TR", 41.0790, 29.0110, 40.9903, 29.0290),
            ("TR", 40.9903, 29.0290, 41.2620, 28.7420), ("TR", 39.9208, 32.8541, 40.1281, 32.9951),
            ("TR", 38.4237, 27.1428, 38.2924, 27.1570), ("TR", 41.0050, 28.9770, 40.7654, 29.9408),
            ("TR", 41.1100, 29.0200, 40.8800, 29.0900), ("TR", 40.1885, 29.0610, 41.0350, 28.9850),
            ("US", 40.7549, -73.9840, 40.6446, -73.7824), ("US", 37.7793, -122.4192, 37.3382, -121.8863),
            ("GB", 51.5074, -0.1278, 51.7520, -1.2577), ("GB", 53.4808, -2.2426, 53.4084, -2.9916)
        ]
        var lines: [String] = []
        for (country, a, b, c, d) in pairs {
            let request = MKDirections.Request()
            request.source = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: a, longitude: b)))
            request.destination = MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: c, longitude: d)))
            request.transportType = .automobile
            request.requestsAlternateRoutes = true
            guard let routes = try? await MKDirections(request: request).calculate().routes else { lines.append("HATA \(country) \(a)"); continue }
            for route in routes {
                for (step, next) in zip(route.steps, route.steps.dropFirst()) where !step.instructions.isEmpty {
                    let text = step.instructions
                    guard ["çıkış", "exit", "ayrım", "Merge", "katıl", "numara"].contains(where: text.contains), step.distance > 40, next.distance > 40 else {
                        lines.append("CUMLE \(country) \(text)"); continue
                    }
                    let before = stride(from: max(0, step.distance - 200), through: step.distance, by: 10).map { point(on: step.polyline, at: $0) }
                    let after = stride(from: 10, through: min(200, next.distance), by: 10).map { point(on: next.polyline, at: $0) }
                    let points = (before + after).map { String(format: "%.6f,%.6f", $0.latitude, $0.longitude) }.joined(separator: " ")
                    lines.append("CIKIS|\(country)|\(text)|\(before.count - 1)|\(points)")
                }
            }
            pause(1)
        }
        var seen = Set<String>()
        note("cikislar", lines.filter { seen.insert($0).inserted })
    }
}
