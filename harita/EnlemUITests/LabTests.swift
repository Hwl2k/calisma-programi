import MapKit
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

    /// Geçici: servis dönel kavşağı Türkçe ve İngilizce nasıl söylüyor?
    @MainActor
    func testRoundaboutPhrases() async throws {
        let trips: [(String, (Double, Double), (Double, Double))] = [
            ("Bodrum", (37.0344, 27.4305), (37.1050, 27.2930)), ("Fethiye", (36.6217, 29.1164), (36.5486, 29.1240)),
            ("Didim", (37.3756, 27.2680), (37.4090, 27.4300)), ("Antalya", (36.8560, 30.7950), (36.8850, 30.7050)),
            ("Kuşadası", (37.8600, 27.2560), (37.7900, 27.2700)), ("Paris", (48.8790, 2.2990), (48.8660, 2.2960)),
            ("Swindon", (51.5680, -1.7790), (51.5560, -1.7600))
        ]
        var lines: [String] = []
        for (name, from, to) in trips {
            let request = MKDirections.Request()
            request.source = MKMapItem(placemark: MKPlacemark(coordinate: .init(latitude: from.0, longitude: from.1)))
            request.destination = MKMapItem(placemark: MKPlacemark(coordinate: .init(latitude: to.0, longitude: to.1)))
            request.transportType = .automobile
            guard let route = try? await MKDirections(request: request).calculate().routes.first else { lines.append("\(name): yok"); continue }
            for step in route.steps where !step.instructions.isEmpty { lines.append("\(name): \(step.instructions)") }
        }
        let note = XCTAttachment(string: lines.joined(separator: "\n"))
        note.name = "kavsak-cumleleri"
        note.lifetime = .keepAlways
        add(note)
    }
}
