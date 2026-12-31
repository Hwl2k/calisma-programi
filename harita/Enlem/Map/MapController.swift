import EnlemCore
import MapKit
import SwiftUI

/// Haritanın görünüm seçenekleri.
struct MapLook: Equatable {
    var isDark = true
    var showsTraffic = true
    var isSatellite = false
    var isTilted = false
    var isNavigating = false
}

/// Tek harita görünümünün sahibi. SwiftUI haritayı hiç yeniden kurmaz; ekranlar buradaki
/// komutları çağırır. Böylece kaydırırken arayüz tarafında yapılacak iş kalmaz.
final class MapController: NSObject {
    let view = MKMapView()

    /// Kullanıcı haritaya parmağıyla dokunup kaydırdı, yakınlaştırdı ya da döndürdü.
    var onGesture: () -> Void = {}
    var onSelectFeature: (MKMapFeatureAnnotation) -> Void = { _ in }
    var onSelectPlace: (Place) -> Void = { _ in }
    var onSelectRoute: (Route.ID) -> Void = { _ in }
    var onLongPress: (Coordinate) -> Void = { _ in }
    var onTrackingChange: (MKUserTrackingMode) -> Void = { _ in }

    private(set) var look = MapLook()
    private var routes: [RouteLayer] = []
    private var styles: [ObjectIdentifier: LineStyle] = [:]
    private var markers: [PlaceAnnotation] = []
    private var bubbles: [RouteBubble] = []
    private var puck: PuckAnnotation?
    private let clock = FrameClock()
    private var userHeading: Double?

    /// Apple'ın gece haritası laciverttir. Yolların üstüne, yazıların altına serilen bu örtü maviyi
    /// çarpma karışımıyla çeker; harita kömür siyahına döner, trafiğin kırmızısı ve turuncusu canlı kalır.
    private let shade = MKPolygon(points: [
        MKMapPoint(x: 0, y: 0), MKMapPoint(x: MKMapRect.world.width, y: 0),
        MKMapPoint(x: MKMapRect.world.width, y: MKMapRect.world.height), MKMapPoint(x: 0, y: MKMapRect.world.height)
    ], count: 4)

    /// İstanbul: konum izni verilmeden önceki açılış görünümü.
    static let fallback = MKCoordinateRegion(
        center: CLLocationCoordinate2D(latitude: 41.0430, longitude: 29.0100),
        latitudinalMeters: 11_000, longitudinalMeters: 11_000
    )

    override init() {
        super.init()
        view.delegate = self
        view.showsUserLocation = false
        view.showsCompass = false
        view.showsScale = false
        view.isPitchEnabled = true
        view.selectableMapFeatures = [.pointsOfInterest]
        view.region = Self.fallback
        view.register(PuckView.self, forAnnotationViewWithReuseIdentifier: Reuse.puck)
        view.register(PlaceMarkerView.self, forAnnotationViewWithReuseIdentifier: Reuse.place)
        view.register(RouteBubbleView.self, forAnnotationViewWithReuseIdentifier: Reuse.bubble)
        view.accessibilityLabel = String(localized: "Map")
        rebuildConfiguration()
        addGestures()
    }

    // MARK: Görünüm

    func apply(_ change: (inout MapLook) -> Void) {
        var next = look
        change(&next)
        guard next != look else { return }
        let previous = look
        look = next
        if next.isDark != previous.isDark { view.overrideUserInterfaceStyle = next.isDark ? .dark : .light }
        rebuildConfiguration()
        if next.isTilted != previous.isTilted, !next.isNavigating {
            let camera = view.camera.copy() as! MKMapCamera
            camera.pitch = next.isTilted ? 62 : 0
            if next.isTilted { camera.centerCoordinateDistance = min(camera.centerCoordinateDistance, 2600) }
            view.setCamera(camera, animated: true)
        }
    }

    private func rebuildConfiguration() {
        // Yükselti verisi ekran kartını en çok yoran katmandır; yalnızca eğik bakışta açılır.
        let elevation: MKMapConfiguration.ElevationStyle = look.isTilted && !look.isNavigating ? .realistic : .flat
        let points: MKPointOfInterestFilter = look.isNavigating
            ? MKPointOfInterestFilter(including: [.gasStation, .evCharger, .parking])
            : .includingAll
        if look.isSatellite {
            let configuration = MKHybridMapConfiguration(elevationStyle: elevation)
            configuration.showsTraffic = look.showsTraffic
            configuration.pointOfInterestFilter = points
            view.preferredConfiguration = configuration
        } else {
            // "Soluk" vurgu (.muted) trafiği hiç çizmez; bu yüzden varsayılan vurgu kullanılır.
            let configuration = MKStandardMapConfiguration(elevationStyle: elevation, emphasisStyle: .default)
            configuration.showsTraffic = look.showsTraffic
            configuration.pointOfInterestFilter = points
            view.preferredConfiguration = configuration
        }
        view.overrideUserInterfaceStyle = look.isDark ? .dark : .light

        let needsShade = look.isDark && !look.isSatellite
        if needsShade, view.overlays.isEmpty || !view.overlays.contains(where: { $0 === shade }) {
            view.insertOverlay(shade, at: 0, level: .aboveRoads)
        } else if !needsShade {
            view.removeOverlay(shade)
        }
    }

    /// Panelin kapladığı alan. Apple logosu ve yasal bağlantı her zaman görünür kalmalıdır.
    func setInsets(top: CGFloat = 0, bottom: CGFloat) {
        let insets = UIEdgeInsets(top: top, left: 8, bottom: bottom, right: 8)
        guard view.layoutMargins != insets else { return }
        view.layoutMargins = insets
    }

    // MARK: Kamera

    func show(_ coordinate: Coordinate, distance: Double = 1800, animated: Bool = true) {
        view.setUserTrackingMode(.none, animated: false)
        let camera = MKMapCamera(
            lookingAtCenter: CLLocationCoordinate2D(coordinate), fromDistance: distance,
            pitch: look.isTilted ? 55 : 0, heading: 0
        )
        view.setCamera(camera, animated: animated)
    }

    /// Bütün noktaları panel ve üst kart arasındaki boş alana sığdırır.
    func fit(_ coordinates: [Coordinate], padding: UIEdgeInsets, animated: Bool = true) {
        guard !coordinates.isEmpty else { return }
        view.setUserTrackingMode(.none, animated: false)
        let rect = coordinates.reduce(MKMapRect.null) { rect, c in
            rect.union(MKMapRect(origin: MKMapPoint(CLLocationCoordinate2D(c)), size: MKMapSize(width: 1, height: 1)))
        }
        view.setVisibleMapRect(rect, edgePadding: padding, animated: animated)
    }

    func track(_ mode: MKUserTrackingMode) {
        view.showsUserLocation = true
        view.setUserTrackingMode(mode, animated: true)
    }

    var visibleRegion: MKCoordinateRegion { view.region }

    // MARK: Konum

    func setUserHeading(_ heading: Double?) {
        userHeading = heading
        orientUserDot()
    }

    private func orientUserDot() {
        guard puck == nil, let dot = view.view(for: view.userLocation) as? PuckView else { return }
        dot.orient(heading: userHeading.map { $0 - view.camera.heading })
    }

    /// Navigasyon imlecini gösterir; `nil` gezinme moduna döner.
    func setPuck(_ coordinate: Coordinate?) {
        if let coordinate {
            view.setUserTrackingMode(.none, animated: false)
            view.showsUserLocation = false
            if let puck {
                puck.coordinate = CLLocationCoordinate2D(coordinate)
            } else {
                let puck = PuckAnnotation(coordinate: CLLocationCoordinate2D(coordinate))
                self.puck = puck
                view.addAnnotation(puck)
            }
        } else if let puck {
            view.removeAnnotation(puck)
            self.puck = nil
            view.showsUserLocation = true
        }
    }

    /// Kameranın o anki duruşu
    var pose: CameraPose {
        let camera = view.camera
        return CameraPose(
            center: Coordinate(camera.centerCoordinate), distance: camera.centerCoordinateDistance,
            pitch: camera.pitch, heading: camera.heading
        )
    }

    /// Navigasyonun her karesinde çağrılır: imleci taşır, verilirse kamerayı da götürür.
    func follow(puck position: Coordinate, heading: Double, camera pose: CameraPose?) {
        puck?.coordinate = CLLocationCoordinate2D(position)
        if let pose {
            view.camera = MKMapCamera(
                lookingAtCenter: CLLocationCoordinate2D(pose.center), fromDistance: pose.distance,
                pitch: pose.pitch, heading: pose.heading
            )
        }
        guard let puck, let arrow = view.view(for: puck) as? PuckView else { return }
        arrow.orient(heading: heading - view.camera.heading, pitch: view.camera.pitch)
    }

    // MARK: Rotalar

    /// Rotaları çizer. Seçili olan üstte ve belirgin, diğerleri soluktur.
    func show(routes newRoutes: [Route], selected: Route.ID?, bubbles texts: [Route.ID: String] = [:], animated: Bool = false) {
        clearRoutes()
        // Seçili rota en son eklenir ki üstte dursun.
        for route in newRoutes.filter({ $0.id != selected }) + newRoutes.filter({ $0.id == selected }) {
            let isSelected = route.id == selected
            let coordinates = route.path.coordinates.map(CLLocationCoordinate2D.init)
            let casing = MKPolyline(coordinates: coordinates, count: coordinates.count)
            let line = MKPolyline(coordinates: coordinates, count: coordinates.count)
            styles[ObjectIdentifier(casing)] = isSelected ? .casing : .alternateCasing
            styles[ObjectIdentifier(line)] = isSelected ? .line : .alternate
            view.addOverlays([casing, line], level: .aboveRoads)
            routes.append(RouteLayer(route: route, casing: casing, line: line))

            if let text = texts[route.id] {
                let others = newRoutes.filter { $0.id != route.id }.map(\.path)
                let bubble = RouteBubble(
                    routeID: route.id, text: text, isSelected: isSelected,
                    coordinate: CLLocationCoordinate2D(route.path.distinctPoint(from: others))
                )
                bubbles.append(bubble)
            }
        }
        view.addAnnotations(bubbles)
        if animated, !UIAccessibility.isReduceMotionEnabled, let layer = routes.last { draw(layer) }
    }

    func clearRoutes() {
        clock.stop()
        view.removeOverlays(routes.flatMap { [$0.casing, $0.line] })
        view.removeAnnotations(bubbles)
        routes = []
        bubbles = []
        styles = [:]
    }

    /// Rota çizgisi başlangıçtan varışa doğru akarak belirir.
    private func draw(_ layer: RouteLayer) {
        var start: TimeInterval?
        clock.onFrame = { [weak self] now in
            guard let self else { return }
            let begin = start ?? now
            start = begin
            let t = min(1, (now - begin) / 0.75)
            let eased = 1 - pow(1 - t, 3)
            for overlay in [layer.casing, layer.line] {
                guard let renderer = self.view.renderer(for: overlay) as? MKPolylineRenderer else { continue }
                renderer.strokeEnd = eased
                renderer.setNeedsDisplay()
            }
            if t >= 1 { self.clock.stop() }
        }
        clock.start()
    }

    /// Gidilen kısmı çizgiden siler.
    func trimSelectedRoute(traveled: Double) {
        guard let layer = routes.last else { return }
        let start = layer.fraction(at: traveled)
        for overlay in [layer.casing, layer.line] {
            guard let renderer = view.renderer(for: overlay) as? MKPolylineRenderer,
                  abs(renderer.strokeStart - start) > 0.0001 else { continue }
            renderer.strokeStart = start
            renderer.setNeedsDisplay()
        }
    }

    // MARK: Yer işaretleri

    func show(places: [Place], selected: Place.ID? = nil) {
        view.removeAnnotations(markers)
        markers = places.map { PlaceAnnotation(place: $0, role: $0.id == selected ? .selected : .result) }
        view.addAnnotations(markers)
    }

    func showEndpoints(origin: Coordinate?, destination: Place) {
        view.removeAnnotations(markers)
        markers = [PlaceAnnotation(place: destination, role: .destination)]
        if let origin {
            markers.append(PlaceAnnotation(place: Place(name: "", address: "", coordinate: origin), role: .origin))
        }
        view.addAnnotations(markers)
    }

    func clearPlaces() {
        view.removeAnnotations(markers)
        markers = []
        for annotation in view.selectedAnnotations { view.deselectAnnotation(annotation, animated: false) }
    }

    // MARK: Dokunuşlar

    private func addGestures() {
        let press = UILongPressGestureRecognizer(target: self, action: #selector(longPress(_:)))
        press.minimumPressDuration = 0.45
        view.addGestureRecognizer(press)

        for recognizer in [
            UIPanGestureRecognizer(target: self, action: #selector(touched(_:))),
            UIPinchGestureRecognizer(target: self, action: #selector(touched(_:))),
            UIRotationGestureRecognizer(target: self, action: #selector(touched(_:)))
        ] {
            recognizer.delegate = self
            recognizer.cancelsTouchesInView = false
            view.addGestureRecognizer(recognizer)
        }

        let tap = UITapGestureRecognizer(target: self, action: #selector(tapped(_:)))
        tap.delegate = self
        tap.cancelsTouchesInView = false
        view.addGestureRecognizer(tap)
    }

    @objc private func longPress(_ press: UILongPressGestureRecognizer) {
        guard press.state == .began else { return }
        onLongPress(Coordinate(view.convert(press.location(in: view), toCoordinateFrom: view)))
    }

    @objc private func touched(_ recognizer: UIGestureRecognizer) {
        if recognizer.state == .began { onGesture() }
    }

    /// Soluk rotaya dokununca o rota seçilir.
    @objc private func tapped(_ tap: UITapGestureRecognizer) {
        guard routes.count > 1, !look.isNavigating else { return }
        let point = tap.location(in: view)
        let coordinate = Coordinate(view.convert(point, toCoordinateFrom: view))
        let edge = Coordinate(view.convert(CGPoint(x: point.x + 24, y: point.y), toCoordinateFrom: view))
        let reach = coordinate.distance(to: edge)
        let hit = routes
            .compactMap { layer in layer.route.path.project(coordinate).map { (layer.route.id, $0.lateral) } }
            .filter { $0.1 <= reach }
            .min { $0.1 < $1.1 }
        if let hit { onSelectRoute(hit.0) }
    }
}

// MARK: - Çizgiler

private enum LineStyle {
    case line, casing, alternate, alternateCasing

    var color: UIColor {
        switch self {
        case .line: .routeLine
        case .casing, .alternateCasing: .routeCasing
        case .alternate: .routeAlternate
        }
    }

    var width: CGFloat {
        switch self {
        case .line: 7
        case .casing: 12
        case .alternate: 5
        case .alternateCasing: 8
        }
    }
}

private struct RouteLayer {
    let route: Route
    let casing: MKPolyline
    let line: MKPolyline
    /// Her noktanın çizgi üzerindeki payı (0...1). Mercator ölçeği enlemle değiştiği için
    /// metre oranı kullanılsaydı uzun kuzey-güney rotalarında çizgi imleçten kopardı.
    let fractions: [Double]

    init(route: Route, casing: MKPolyline, line: MKPolyline) {
        self.route = route
        self.casing = casing
        self.line = line
        let points = UnsafeBufferPointer(start: line.points(), count: line.pointCount)
        var total = 0.0
        var sums: [Double] = []
        sums.reserveCapacity(points.count)
        for i in points.indices {
            if i > 0 { total += hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y) }
            sums.append(total)
        }
        fractions = total > 0 ? sums.map { $0 / total } : sums
    }

    func fraction(at distance: Double) -> CGFloat {
        let offsets = route.path.offsets
        guard let i = offsets.firstIndex(where: { $0 >= distance }), i > 0, fractions.count == offsets.count else {
            return distance <= 0 ? 0 : 1
        }
        let t = (distance - offsets[i - 1]) / (offsets[i] - offsets[i - 1])
        return fractions[i - 1] + (fractions[i] - fractions[i - 1]) * t
    }
}

// MARK: - MKMapViewDelegate

extension MapController: MKMapViewDelegate {
    private enum Reuse {
        static let puck = "puck", place = "place", bubble = "bubble"
    }

    func mapView(_ mapView: MKMapView, rendererFor overlay: any MKOverlay) -> MKOverlayRenderer {
        if let shade = overlay as? MKPolygon {
            let renderer = MKPolygonRenderer(polygon: shade)
            renderer.fillColor = UIColor(red: 0.74, green: 0.62, blue: 0.53, alpha: 1)
            renderer.blendMode = .multiply
            #if DEBUG
            if let lab = Lab.shade { renderer.fillColor = lab.color; renderer.blendMode = lab.mode }
            #endif
            return renderer
        }
        guard let line = overlay as? MKPolyline else { return MKOverlayRenderer(overlay: overlay) }
        let style = styles[ObjectIdentifier(line)] ?? .alternate
        let renderer = MKPolylineRenderer(polyline: line)
        renderer.strokeColor = style.color.resolvedColor(with: UITraitCollection(userInterfaceStyle: look.isDark ? .dark : .light))
        renderer.lineWidth = style.width
        renderer.lineCap = .round
        renderer.lineJoin = .round
        #if DEBUG
        if let lab = Lab.lines[style == .line ? "line" : style == .casing ? "casing" : ""] {
            renderer.strokeColor = lab.color
            renderer.lineWidth = lab.width
            renderer.blendMode = lab.mode
        }
        #endif
        return renderer
    }

    func mapView(_ mapView: MKMapView, viewFor annotation: any MKAnnotation) -> MKAnnotationView? {
        switch annotation {
        case is MKUserLocation:
            let dot = mapView.dequeueReusableAnnotationView(withIdentifier: Reuse.puck, for: annotation) as! PuckView
            dot.style = .dot
            return dot
        case is PuckAnnotation:
            let arrow = mapView.dequeueReusableAnnotationView(withIdentifier: Reuse.puck, for: annotation) as! PuckView
            arrow.style = .arrow
            return arrow
        case is PlaceAnnotation:
            return mapView.dequeueReusableAnnotationView(withIdentifier: Reuse.place, for: annotation)
        case is RouteBubble:
            return mapView.dequeueReusableAnnotationView(withIdentifier: Reuse.bubble, for: annotation)
        default:
            return nil
        }
    }

    func mapView(_ mapView: MKMapView, didSelect annotation: any MKAnnotation) {
        switch annotation {
        case let feature as MKMapFeatureAnnotation:
            onSelectFeature(feature)
        case let marker as PlaceAnnotation:
            if marker.role == .result { onSelectPlace(marker.place) }
            mapView.deselectAnnotation(marker, animated: false)
        case let bubble as RouteBubble:
            onSelectRoute(bubble.routeID)
            mapView.deselectAnnotation(bubble, animated: false)
        default:
            mapView.deselectAnnotation(annotation, animated: false)
        }
    }

    func mapView(_ mapView: MKMapView, didChange mode: MKUserTrackingMode, animated: Bool) {
        onTrackingChange(mode)
    }

    func mapViewDidChangeVisibleRegion(_ mapView: MKMapView) {
        if userHeading != nil { orientUserDot() }
    }
}

extension MapController: UIGestureRecognizerDelegate {
    func gestureRecognizer(_ a: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith b: UIGestureRecognizer) -> Bool { true }
}

// MARK: - Dönüşümler

nonisolated extension CLLocationCoordinate2D {
    init(_ c: Coordinate) { self.init(latitude: c.latitude, longitude: c.longitude) }
}

nonisolated extension Coordinate {
    init(_ c: CLLocationCoordinate2D) { self.init(latitude: c.latitude, longitude: c.longitude) }
}

/// Haritayı SwiftUI'ye yerleştirir. Güncelleme yöntemi bilerek boştur.
struct MapCanvas: UIViewRepresentable {
    let controller: MapController

    func makeUIView(context: Context) -> MKMapView { controller.view }
    func updateUIView(_ view: MKMapView, context: Context) {}
}

#if DEBUG
/// Geçici: harita tonu ve rota çizgisi denemeleri.
@MainActor enum Lab {
    struct Paint { var color: UIColor; var width: CGFloat; var mode: CGBlendMode }
    private static func parse(_ text: String) -> Paint {
        let p = text.split(separator: ",").map(String.init)
        let n = p.prefix(5).map { CGFloat(Double($0)!) }
        let modes: [String: CGBlendMode] = [
            "normal": .normal, "multiply": .multiply, "overlay": .overlay, "plusLighter": .plusLighter, "screen": .screen,
            "softLight": .softLight, "colorDodge": .colorDodge, "hardLight": .hardLight, "saturation": .saturation, "color": .color
        ]
        return Paint(color: UIColor(red: n[0], green: n[1], blue: n[2], alpha: n[3]), width: n[4], mode: modes[p[5]]!)
    }
    private static let environment = ProcessInfo.processInfo.environment
    static let shade = environment["LAB_SHADE"].map(parse)
    static let lines: [String: Paint] = [
        "line": environment["LAB_LINE"].map(parse), "casing": environment["LAB_CASING"].map(parse)
    ].compactMapValues { $0 }
}
#endif
