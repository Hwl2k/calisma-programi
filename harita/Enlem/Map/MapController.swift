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
    /// Navigasyon çizgisinin henüz geçilmemiş parçaları
    private var guidance: [GuidancePiece] = []
    private var strokes: [ObjectIdentifier: RouteStroke] = [:]
    /// Rota çizgisi baştan sona akarak beliriyor.
    private var isDrawing = false
    /// Kamera yolda; ekran koordinatları henüz oturmadı.
    private var isMoving = false
    private var markers: [PlaceAnnotation] = []
    private var balloons: [RouteBalloon] = []
    private var puck: PuckAnnotation?
    private let clock = FrameClock()
    private var userHeading: Double?

    private var margins = UIEdgeInsets.zero
    private var tints: [Tint] = []
    private var shades: [MKPolygon] = []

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
        view.register(RouteBalloonView.self, forAnnotationViewWithReuseIdentifier: Reuse.balloon)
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
        #if DEBUG
        if ProcessInfo.processInfo.environment["LAB_BUILDINGS"] == "0" { view.showsBuildings = false }
        #endif

        let tints = Tint.tints(for: look)
        guard tints != self.tints else { return }
        self.tints = tints
        view.removeOverlays(shades)
        shades = tints.map { _ in Tint.world() }
        for (index, shade) in shades.enumerated() { view.insertOverlay(shade, at: index, level: .aboveRoads) }
    }

    /// Dükkân ve lokantaların sarı-turuncu simgeleri trafikle karışır; bunlar haritada değil, aramada çıkar.
    private static let landmarks = MKPointOfInterestFilter(including: [
        .airport, .publicTransport, .marina, .gasStation, .evCharger, .parking, .hospital, .university,
        .museum, .landmark, .nationalMonument, .castle, .fortress, .stadium, .conventionCenter,
        .park, .nationalPark, .beach, .zoo, .amusementPark
    ])
    private static let roadside = MKPointOfInterestFilter(including: [.gasStation, .evCharger, .parking])

    /// Panelin kapladığı yükseklik. Apple logosu ve yasal bağlantı her zaman görünür kalmalıdır.
    var panelHeight: CGFloat = 0 { didSet { updateMargins() } }

    /// Navigasyonda imleç ekranın alt yarısında durur; önündeki yol daha uzun görünür.
    var looksAhead = false { didSet { updateMargins() } }

    private func updateMargins() {
        let next = UIEdgeInsets(top: looksAhead ? view.bounds.height * 0.34 : 0, left: 8, bottom: panelHeight, right: 8)
        guard margins != next else { return }
        margins = next
        view.layoutMargins = next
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
        if isDrawing, let selected { draw(selected) } else { placeBalloons() }
    }

    private var selected: RouteLayer? { routes.last { $0.isSelected } }

    private func add(_ line: RouteLine) {
        guard !line.parts.isEmpty else { return }
        let overlays: [any MKOverlay] = RouteStroke.strokes(line.isSelected ? .selected : .alternate).map { stroke in
            let parts = line.parts.map(polyline)
            let overlay: any MKShape & MKOverlay = line.isSelected ? parts[0] : MKMultiPolyline(parts)
            strokes[ObjectIdentifier(overlay)] = stroke
            return overlay
        }
        view.addOverlays(overlays, level: .aboveRoads)
        routes.append(RouteLayer(line, overlays: overlays))
    }

    private func polyline(_ part: [Coordinate]) -> MKPolyline {
        let points = part.map { CLLocationCoordinate2D($0) }
        return MKPolyline(coordinates: points, count: points.count)
    }

    func clearRoutes() {
        clock.stop()
        isDrawing = false
        view.removeOverlays(routes.flatMap(\.overlays))
        view.removeOverlays(guidance.flatMap(\.lines))
        view.removeAnnotations(balloons)
        routes = []
        guidance = []
        balloons = []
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
                self.placeBalloons()
            }
        }
        clock.start()
    }

    /// Navigasyon çizgisini kısa parçalar hâlinde çizer. İlerledikçe yalnızca imlecin altındaki parça
    /// yenilenir; beş yüz kilometrelik yolda da iş artmaz.
    func showGuidance(along path: RoutePath) {
        clearRoutes()
        let passes = RouteStroke.strokes(.guidance)
        guidance = path.pieces(of: max(1500, path.length / 60)).map { piece in
            GuidancePiece(range: piece.range, lines: passes.map { _ in polyline(piece.points) })
        }
        // Bütün kenarlar bütün çizgilerin altına girer; parçaların ek yeri görünmez.
        for (index, stroke) in passes.enumerated() {
            let lines = guidance.map { $0.lines[index] }
            for line in lines { strokes[ObjectIdentifier(line)] = stroke }
            view.addOverlays(lines, level: .aboveRoads)
        }
    }

    /// Gidilen kısmı çizgiden siler.
    func trimGuidance(at traveled: Double) {
        while guidance.count > 1, guidance[0].range.upperBound <= traveled {
            view.removeOverlays(guidance.removeFirst().lines)
        }
        guard let piece = guidance.first else { return }
        let share = (traveled - piece.range.lowerBound) / (piece.range.upperBound - piece.range.lowerBound)
        for line in piece.lines {
            guard let renderer = view.renderer(for: line) as? MKPolylineRenderer else { continue }
            renderer.strokeStart = min(1, max(0, share))
            renderer.setNeedsDisplay()
        }
    }

    /// Süre balonlarını yerleştirir. Harita durunca yinelenir: yakınlaştırınca ya da kaydırınca her balon,
    /// yolunun ekranda göründüğü yere taşınır. Yeri hâlâ uygun olan balon kıpırdamaz.
    private func placeBalloons() {
        guard !routes.isEmpty, !isDrawing, !isMoving else { return }
        func screen(_ coordinate: Coordinate) -> CGPoint {
            view.convert(CLLocationCoordinate2D(coordinate), toPointTo: view)
        }
        let layers = Array(routes.reversed())   // seçili olan önce
        let lines = layers.map { $0.samples(in: view.visibleMapRect) }
        let paths = lines.map { line in line.map { screen($0) } }

        let bottom = view.bounds.height - view.layoutMargins.bottom   // panelin üst kenarı
        let top = view.safeAreaInsets.top + 52
        let area = CGRect(x: 10, y: top, width: view.bounds.width - 20, height: max(0, bottom - 28 - top))
        // Sağ alttaki düğmeler, varış ve başlangıç işaretleri
        var taken = [CGRect(x: view.bounds.width - 80, y: bottom - 176, width: 80, height: 176)]
        taken += markers.map { marker in
            let point = screen(marker.place.coordinate)
            return marker.role == .destination
                ? CGRect(x: point.x - 18, y: point.y - 44, width: 36, height: 50)
                : CGRect(x: point.x - 16, y: point.y - 16, width: 32, height: 32)
        }
        if let start = routes.first?.route.path.coordinates.first {
            let point = screen(start)
            taken.append(CGRect(x: point.x - 20, y: point.y - 20, width: 40, height: 40))
        }

        var next: [RouteBalloon] = []
        for (index, layer) in layers.enumerated() {
            let size = RouteBalloonView.size(layer.label, isSelected: layer.isSelected)
            func isFree(_ frame: CGRect) -> Bool { area.contains(frame) && !taken.contains { $0.intersects(frame) } }
            let current = balloons.first { $0.routeID == layer.route.id }
            if let current, case let frame = current.corner.frame(tip: screen(current.point), size: size), isFree(frame) {
                next.append(current)
                taken.append(frame.insetBy(dx: -6, dy: -6))
                continue
            }
            let others = paths.enumerated().flatMap { $0.offset == index ? [] : $0.element }
            guard let spot = BalloonLayout.place(size: size, along: paths[index], others: others, in: area, avoiding: taken) else { continue }
            next.append(RouteBalloon(
                routeID: layer.route.id, text: layer.label, isSelected: layer.isSelected,
                point: lines[index][spot.index], corner: spot.corner
            ))
            taken.append(spot.frame.insetBy(dx: -6, dy: -6))
        }
        view.removeAnnotations(balloons.filter { old in !next.contains { $0 === old } })
        view.addAnnotations(next.filter { new in !balloons.contains { $0 === new } })
        balloons = next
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
        guard routes.count > 1 else { return }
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
    enum Role { case selected, alternate, guidance }

    var color: UIColor
    var width: CGFloat

    /// Önce kenar, üstüne çizgi. MapKit canlı trafiği rotaların üstüne çizer; bu yüzden seçili
    /// rotanın sıkışık yerleri, düz çizginin üzerinde kendiliğinden kırmızı ve turuncu görünür.
    static func strokes(_ role: Role) -> [RouteStroke] {
        let (edge, width, color): (CGFloat, CGFloat, UIColor) = switch role {
        case .selected: (13, 8, .routeLine)
        case .alternate: (8, 5, .routeAlternate)
        case .guidance: (17, 12, .routeLine)
        }
        return [RouteStroke(color: .routeCasing, width: edge), RouteStroke(color: color, width: width)]
    }
}

/// Navigasyon çizgisinin bir parçası: rota üzerindeki aralığı ve boyama geçişleri
private struct GuidancePiece {
    let range: ClosedRange<Double>
    let lines: [MKPolyline]
}

/// Haritanın rengini değiştiren örtü. Yolların üstüne, trafiğin ve yazıların altına serilir.
/// Apple'ın gece haritası laciverttir; çarpma karışımı maviyi çeker ve harita kömür siyahına döner.
private struct Tint: Equatable {
    var color: UIColor
    var mode: CGBlendMode

    static func tints(for look: MapLook) -> [Tint] {
        #if DEBUG
        if let lab = Lab.tints { return lab }
        #endif
        guard look.isDark, !look.isSatellite else { return [] }
        return [Tint(color: UIColor(red: 0.74, green: 0.62, blue: 0.53, alpha: 1), mode: .multiply)]
    }

    static func world() -> MKPolygon {
        let size = MKMapRect.world.size
        return MKPolygon(points: [
            MKMapPoint(x: 0, y: 0), MKMapPoint(x: size.width, y: 0),
            MKMapPoint(x: size.width, y: size.height), MKMapPoint(x: 0, y: size.height)
        ], count: 4)
    }
}

/// Rota seçiminde haritaya çizilen yol.
struct RouteLine {
    let route: Route
    let isSelected: Bool
    /// Çizilecek parçalar; seçenekler yalnızca seçili rotadan ayrıldıkları yerde çizilir.
    let parts: [[Coordinate]]
    /// Süre balonunun yazısı
    let label: String

    init(_ route: Route, isSelected: Bool, parts: [[Coordinate]], label: String) {
        self.route = route
        self.isSelected = isSelected
        self.parts = isSelected ? [route.path.coordinates] : parts
        self.label = label
    }
}

private struct RouteLayer {
    let route: Route
    let isSelected: Bool
    let label: String
    /// Aynı çizginin boyama geçişleri, alttan üste
    let overlays: [any MKOverlay]
    private let points: [MKMapPoint]

    init(_ line: RouteLine, overlays: [any MKOverlay]) {
        route = line.route
        isSelected = line.isSelected
        label = line.label
        self.overlays = overlays
        points = line.route.path.coordinates.map { MKMapPoint(CLLocationCoordinate2D($0)) }
    }

    /// Rotanın `rect` içinde kalan bölümünden eşit aralıklı noktalar
    func samples(in rect: MKMapRect, count: Int = 64) -> [Coordinate] {
        guard let first = points.firstIndex(where: rect.contains), let last = points.lastIndex(where: rect.contains) else { return [] }
        let offsets = route.path.offsets
        let start = offsets[max(0, first - 1)], end = offsets[min(offsets.count - 1, last + 1)]
        return (0..<count).map { route.path.coordinate(at: start + (end - start) * Double($0) / Double(count - 1)) }
    }
}

// MARK: - MKMapViewDelegate

extension MapController: MKMapViewDelegate {
    private enum Reuse {
        static let puck = "puck", place = "place", balloon = "balloon"
    }

    func mapView(_ mapView: MKMapView, rendererFor overlay: any MKOverlay) -> MKOverlayRenderer {
        if let shade = overlay as? MKPolygon, let index = shades.firstIndex(of: shade) {
            let renderer = MKPolygonRenderer(polygon: shade)
            renderer.fillColor = tints[index].color
            renderer.blendMode = tints[index].mode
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
        case is RouteBalloon:
            return mapView.dequeueReusableAnnotationView(withIdentifier: Reuse.balloon, for: annotation)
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
        case let balloon as RouteBalloon:
            onSelectRoute(balloon.routeID)
            mapView.deselectAnnotation(balloon, animated: false)
        default:
            mapView.deselectAnnotation(annotation, animated: false)
        }
    }

    func mapView(_ mapView: MKMapView, didChange mode: MKUserTrackingMode, animated: Bool) {
        onTrackingChange(mode)
    }

    func mapView(_ mapView: MKMapView, didAdd views: [MKAnnotationView]) {
        let balloons = views.filter { $0 is RouteBalloonView }
        for balloon in balloons { balloon.alpha = 0 }
        UIView.animate(withDuration: 0.25) { for balloon in balloons { balloon.alpha = 1 } }
    }

    func mapView(_ mapView: MKMapView, regionWillChangeAnimated animated: Bool) {
        isMoving = true
    }

    func mapView(_ mapView: MKMapView, regionDidChangeAnimated animated: Bool) {
        isMoving = false
        placeBalloons()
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
/// Geçici: harita tonu denemeleri. Biçim: "r,g,b,a,karışım;…"
private enum Lab {
    static let tints: [Tint]? = ProcessInfo.processInfo.environment["LAB_TINT"].map { text in
        let modes: [String: CGBlendMode] = [
            "normal": .normal, "multiply": .multiply, "screen": .screen, "saturation": .saturation, "color": .color
        ]
        return text.split(separator: ";").map { part in
            let fields = part.split(separator: ",").map(String.init)
            let n = fields.prefix(4).map { CGFloat(Double($0)!) }
            return Tint(color: UIColor(red: n[0], green: n[1], blue: n[2], alpha: n[3]), mode: modes[fields[4]]!)
        }
    }
}
#endif
