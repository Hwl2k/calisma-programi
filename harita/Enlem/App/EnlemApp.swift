import MapKit
import SwiftUI

@main
struct EnlemApp: App {
    var body: some Scene {
        WindowGroup {
            MapProbe().ignoresSafeArea()
        }
    }
}

/// İlk deneme: harita, trafik ve rota çizgisi seçeneklerini simülatörde yan yana görmek için.
struct MapProbe: UIViewRepresentable {
    final class Coordinator: NSObject, MKMapViewDelegate {
        var solid = false
        func mapView(_ mapView: MKMapView, rendererFor overlay: any MKOverlay) -> MKOverlayRenderer {
            let r = MKPolylineRenderer(overlay: overlay)
            r.lineCap = .round
            r.lineJoin = .round
            r.strokeColor = solid ? .white : UIColor.white.withAlphaComponent(0.32)
            r.lineWidth = solid ? 6 : 16
            return r
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> MKMapView {
        let variant = ProcessInfo.processInfo.environment["VARIANT"] ?? "dark-muted"
        let map = MKMapView()
        map.delegate = context.coordinator
        context.coordinator.solid = variant.contains("solid")
        let config = MKStandardMapConfiguration(
            elevationStyle: variant.contains("3d") ? .realistic : .flat,
            emphasisStyle: variant.contains("muted") ? .muted : .default
        )
        config.showsTraffic = !variant.contains("notraffic")
        map.preferredConfiguration = config
        map.overrideUserInterfaceStyle = variant.contains("light") ? .light : .dark
        let center = CLLocationCoordinate2D(latitude: 41.0605, longitude: 29.0100)
        map.camera = MKMapCamera(
            lookingAtCenter: center,
            fromDistance: variant.contains("3d") ? 1400 : 14000,
            pitch: variant.contains("3d") ? 60 : 0,
            heading: 0
        )
        if variant.contains("route") {
            Task {
                let request = MKDirections.Request()
                request.source = MKMapItem(placemark: MKPlacemark(coordinate: .init(latitude: 41.0790, longitude: 29.0110)))
                request.destination = MKMapItem(placemark: MKPlacemark(coordinate: .init(latitude: 40.9903, longitude: 29.0290)))
                request.transportType = .automobile
                if let route = try? await MKDirections(request: request).calculate().routes.first {
                    map.addOverlay(route.polyline, level: .aboveRoads)
                    map.setVisibleMapRect(
                        route.polyline.boundingMapRect,
                        edgePadding: .init(top: 120, left: 50, bottom: 200, right: 50),
                        animated: false
                    )
                }
            }
        }
        return map
    }

    func updateUIView(_ uiView: MKMapView, context: Context) {}
}
