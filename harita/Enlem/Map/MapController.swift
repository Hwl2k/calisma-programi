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
    private var strokes: [ObjectIdentifier: RouteStroke] = [:]
    /// Rota çizgisi baştan sona akarak beliriyor.
    private var isDrawing = false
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
        let points = look.isNavigating ? Self.roadside : Self.landmarks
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

        let isShaded = view.overlays.contains { $0 === shade }
        if look.isDark, !look.isSatellite {
            if !isShaded { view.insertOverlay(shade, at: 0, level: .aboveRoads) }
        } else if isShaded {
            view.removeOverlay(shade)
        }
    }

    /// Dükkân ve lokantaların sarı-turuncu simgeleri trafikle karışır; bunlar haritada değil, aramada çıkar.
    private static let landmarks = MKPointOfInterestFilter(including: [
        .airport, .publicTransport, .marina, .gasStation, .evCharger, .parking, .hospital, .university,
        .museum, .landmark, .nationalMonument, .castle, .fortress, .stadium, .conventionCenter,
        .park, .nationalPark, .beach, .zoo, .amusementPark
    ])
    private static let roadside = MKPointOfInterestFilter(including: [.gasStation, .evCharger, .parking])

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
        guard let first = coordinates.first else { return }
        view.setUserTrackingMode(.none, animated: false)
        // Uzun rotada on binlerce nokta olur; harita noktasına yalnızca iki köşe çevrilir.
        var south = first.latitude, north = south, west = first.longitude, east = west
        for c in coordinates {
            south = min(south, c.latitude)
            north = max(north, c.latitude)
            west = min(west, c.longitude)
            east = max(east, c.longitude)
        }
        let top = MKMapPoint(CLLocationCoordinate2D(latitude: north, longitude: west))
        let bottom = MKMapPoint(CLLocationCoordinate2D(latitude: south, longitude: east))
        let rect = MKMapRect(x: top.x, y: top.y, width: max(1, bottom.x - top.x), height: max(1, bottom.y - top.y))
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
    func show(_ lines: [RouteLine], animated: Bool = false) {
        clearRoutes()
        isDrawing = animated && !UIAccessibility.isReduceMotionEnabled
        for line in lines where !line.isSelected { add(line) }
        for line in lines where line.isSelected { add(line) }
        view.addAnnotations(bubbles)
        if isDrawing, let selected { draw(selected) }
    }

    private var selected: RouteLayer? { routes.last { $0.isSelected } }

    private func add(_ line: RouteLine) {
        guard !line.parts.isEmpty else { return }
        let overlays: [any MKOverlay] = RouteStroke.strokes(isSelected: line.isSelected, look: look).map { stroke in
            let parts = line.parts.map { part in
                let points = part.map { CLLocationCoordinate2D($0) }
                return MKPolyline(coordinates: points, count: points.count)
            }
            let overlay: any MKShape & MKOverlay = line.isSelected ? parts[0] : MKMultiPolyline(parts)
            strokes[ObjectIdentifier(overlay)] = stroke
            return overlay
        }
        view.addOverlays(overlays, level: .aboveRoads)
        routes.append(RouteLayer(line, overlays: overlays))
        if let bubble = line.bubble {
            bubbles.append(RouteBubble(
                routeID: line.route.id, text: bubble.text, isSelected: line.isSelected,
                coordinate: CLLocationCoordinate2D(bubble.point)
            ))
        }
    }

    func clearRoutes() {
        clock.stop()
        isDrawing = false
        view.removeOverlays(routes.flatMap(\.overlays))
        view.removeAnnotations(bubbles)
        routes = []
        bubbles = []
        strokes = [:]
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
            for overlay in layer.overlays {
                guard let renderer = self.view.renderer(for: overlay) as? MKPolylineRenderer else { continue }
                renderer.strokeEnd = eased
                renderer.setNeedsDisplay()
            }
            if t >= 1 {
                self.isDrawing = false
                self.clock.stop()
            }
        }
        clock.start()
    }

    /// Gidilen kısmı çizgiden siler.
    func trimSelectedRoute(traveled: Double) {
        guard let layer = selected else { return }
        let start = layer.fraction(at: traveled)
        for overlay in layer.overlays {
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
        func lateral(_ layer: RouteLayer) -> Double { layer.route.path.project(coordinate)?.lateral ?? .infinity }
        // Ortak yola dokunmak seçimi değiştirmez.
        if let selected, lateral(selected) <= reach { return }
        let nearest = routes.map { ($0.route.id, lateral($0)) }.min { $0.1 < $1.1 }
        if let nearest, nearest.1 <= reach { onSelectRoute(nearest.0) }
    }
}

// MARK: - Çizgiler

/// Bir çizginin tek boyama geçişi.
private struct RouteStroke {
    var color: UIColor
    var width: CGFloat
    var mode = CGBlendMode.normal

    static func strokes(isSelected: Bool, look: MapLook) -> [RouteStroke] {
        #if DEBUG
        if isSelected, let lab = Lab.route { return lab }
        #endif
        guard isSelected else {
            return [RouteStroke(color: .routeCasing, width: 8), RouteStroke(color: .routeAlternate, width: 5)]
        }
        return tube(isDark: look.isDark, isSatellite: look.isSatellite)
    }

    /// Seçili rota içi boş bir şerittir: kenarları düz beyaz (açık temada siyah), içinden yolun
    /// canlı trafiği görünür. MapKit çizgide delik açamadığı için şerit karışımlarla kurulur:
    ///
    /// 1. Bütün genişlik yarıdan koyu bir aralığa indirilir.
    /// 2. İç kısım ters çevrilir.
    /// 3. Bütün genişlik ters çevrilir: iç eski hâline döner, kenar ters kalır.
    /// 4. Bütün genişlik iki kat parlatılır: ters kenar beyaza doyar, içteki trafik canlanır.
    ///
    /// Açık temada aynı adımlar siyaha doğru işler.
    private static func tube(isDark: Bool, isSatellite: Bool) -> [RouteStroke] {
        let outer: CGFloat = 16, inner: CGFloat = 11
        let squeeze: CGFloat = isSatellite ? 0.5 : isDark ? 0.7 : 0.6
        return [
            RouteStroke(color: UIColor(white: isDark ? squeeze : 1 - squeeze, alpha: 1), width: outer, mode: isDark ? .multiply : .screen),
            RouteStroke(color: .white, width: inner, mode: .difference),
            RouteStroke(color: .white, width: outer, mode: .difference),
            RouteStroke(color: UIColor(white: 0.5, alpha: 1), width: outer, mode: isDark ? .colorDodge : .colorBurn)
        ]
    }
}

/// Haritaya çizilecek rota.
struct RouteLine {
    struct Bubble {
        var text: String
        var point: Coordinate
    }

    let route: Route
    var isSelected = true
    /// Çizilecek parçalar; seçenekler yalnızca seçili rotadan ayrıldıkları yerde çizilir.
    let parts: [[Coordinate]]
    var bubble: Bubble?

    init(_ route: Route) {
        self.route = route
        parts = [route.path.coordinates]
    }

    init(_ route: Route, isSelected: Bool, parts: [[Coordinate]], bubble: Bubble) {
        self.route = route
        self.isSelected = isSelected
        self.parts = isSelected ? [route.path.coordinates] : parts
        self.bubble = bubble
    }
}

private struct RouteLayer {
    let route: Route
    let isSelected: Bool
    /// Aynı çizginin boyama geçişleri, alttan üste
    let overlays: [any MKOverlay]
    /// Her noktanın çizgi üzerindeki payı (0...1). Mercator ölçeği enlemle değiştiği için
    /// metre oranı kullanılsaydı uzun kuzey-güney rotalarında çizgi imleçten kopardı.
    let fractions: [Double]

    init(_ line: RouteLine, overlays: [any MKOverlay]) {
        route = line.route
        isSelected = line.isSelected
        self.overlays = overlays
        let points = line.route.path.coordinates.map { MKMapPoint(CLLocationCoordinate2D($0)) }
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
            if let lab = Lab.shade?.first { renderer.fillColor = lab.color; renderer.blendMode = lab.mode }
            #endif
            return renderer
        }
        guard let stroke = strokes[ObjectIdentifier(overlay)] else { return MKOverlayRenderer(overlay: overlay) }
        let renderer: MKOverlayPathRenderer
        switch overlay {
        case let line as MKPolyline:
            let line = MKPolylineRenderer(polyline: line)
            if isDrawing { line.strokeEnd = 0 }
            renderer = line
        case let lines as MKMultiPolyline: renderer = MKMultiPolylineRenderer(multiPolyline: lines)
        default: return MKOverlayRenderer(overlay: overlay)
        }
        renderer.strokeColor = stroke.color.resolvedColor(with: UITraitCollection(userInterfaceStyle: look.isDark ? .dark : .light))
        renderer.lineWidth = stroke.width
        renderer.blendMode = stroke.mode
        renderer.lineCap = .round
        renderer.lineJoin = .round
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
/// Geçici: harita tonu ve rota çizgisi denemeleri. Biçim: "r,g,b,a,kalınlık,karışım;…"
private enum Lab {
    private static func parse(_ text: String) -> [RouteStroke] {
        let modes: [String: CGBlendMode] = [
            "normal": .normal, "multiply": .multiply, "overlay": .overlay, "plusLighter": .plusLighter, "screen": .screen,
            "difference": .difference, "colorDodge": .colorDodge, "colorBurn": .colorBurn
        ]
        return text.split(separator: ";").map { part in
            let fields = part.split(separator: ",").map(String.init)
            let n = fields.prefix(5).map { CGFloat(Double($0)!) }
            return RouteStroke(color: UIColor(red: n[0], green: n[1], blue: n[2], alpha: n[3]), width: n[4], mode: modes[fields[5]]!)
        }
    }

    private static let environment = ProcessInfo.processInfo.environment
    static let shade = environment["LAB_SHADE"].map { parse($0) }
    static let route = environment["LAB_ROUTE"].map { parse($0) }
}
#endif
