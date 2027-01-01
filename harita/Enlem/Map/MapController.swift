import EnlemCore
@preconcurrency import MapLibre
import OSLog
import SwiftUI

/// Haritanın görünüm seçenekleri.
struct MapLook: Equatable {
    var isDark = false
    var showsTraffic = true
    var isTilted = false
    var isNavigating = false
    var trafficKey: String?
    var routeColor: String?
}

/// Haritanın konumu izleme biçimi
enum Tracking { case none, follow, heading }

/// Tek harita görünümünün sahibi. SwiftUI haritayı hiç yeniden kurmaz; ekranlar buradaki
/// komutları çağırır. Böylece kaydırırken arayüz tarafında yapılacak iş kalmaz.
final class MapController: NSObject {
    /// Harita ve üstündeki işaretler
    let canvas = Canvas()
    private let view: MLNMapView
    private let board = PinBoard()

    /// Kullanıcı haritaya parmağıyla dokunup kaydırdı, yakınlaştırdı ya da döndürdü.
    var onGesture: () -> Void = {}
    var onSelectPlace: (Place) -> Void = { _ in }
    /// Haritanın kendi simgesine dokunuldu; adres henüz bilinmiyor.
    var onSelectFeature: (Place) -> Void = { _ in }
    var onSelectRoute: (Route.ID) -> Void = { _ in }
    var onLongPress: (Coordinate) -> Void = { _ in }
    var onTrackingChange: (Tracking) -> Void = { _ in }
    var onRotate: (Double) -> Void = { _ in }
    /// Harita durdu; ortasındaki nokta
    var onSettle: (Coordinate) -> Void = { _ in }

    private(set) var look = MapLook()
    /// Stil yeniden yüklenince kaynaklar buradan doldurulur.
    private var content: [String: [MLNPolylineFeature]] = [:]
    private var isStyleReady = false

    private var routes: [RouteLine] = []
    private var guidance: Guidance?
    /// Rota çizgisi baştan sona akarak beliriyor.
    private var isDrawing = false
    /// Kamera yolda; ekran koordinatları henüz oturmadı.
    private var isMoving = false
    private var isFollowing = false
    private var markers: [PlacePin] = []
    private var balloons: [RouteBalloon] = []
    private var alertPins: [AlertPin] = []
    private var turn: LabelPin?
    private var street: LabelPin?
    private var puck: PuckPin?
    private let dot = PuckPin(style: .dot)
    private let drawClock = FrameClock()
    private let glideClock = FrameClock()
    private var userHeading: Double?
    private var user: Coordinate?
    private var tracking = Tracking.none { didSet { if tracking != oldValue { onTrackingChange(tracking) } } }
    /// Yarıda kesilirse (panel boyu değişti, harita yeni yerleşti) baştan başlatılan kamera hareketi
    private var flight: (() -> Void)?
    private var flightID = 0
    /// Kamera yoldayken imleç onu çekmez.
    private var isFlying: Bool { flight != nil }
    private let log = Logger(subsystem: "Enlem", category: "harita")
    private var turnedHeading = HeadingSmoother()

    private var margins = UIEdgeInsets.zero

    /// İstanbul: konum izni verilmeden önceki açılış görünümü.
    static let fallback = Coordinate(latitude: 41.0430, longitude: 29.0100)

    override init() {
        view = MLNMapView(frame: CGRect(x: 0, y: 0, width: 400, height: 860), styleJSON: Self.style(for: MapLook()).json)
        super.init()
        canvas.frame = view.frame
        for layer in [view, board] {
            layer.frame = canvas.bounds
            canvas.addSubview(layer)
        }
        canvas.onResize = { [weak self] in self?.flight?() }
        view.delegate = self
        view.automaticallyAdjustsContentInset = false
        view.preferredFramesPerSecond = MLNMapViewPreferredFramesPerSecond(rawValue: 60)
        view.showsUserLocation = false
        // Kaynak bilgisi uygulamanın kendi yazısında durur (MapControls).
        view.logoView.isHidden = true
        view.attributionButton.isHidden = true
        view.showsCompassView = false
        view.showsScale = false
        view.maximumPitch = 60
        view.minimumZoomLevel = 3
        view.camera = Self.camera(CameraPose(center: Self.fallback, distance: 15_000, pitch: 0, heading: 0))
        board.point = { [view] in view.convert(CLLocationCoordinate2D($0), toPointTo: view) }
        canvas.accessibilityLabel = String(localized: "Map")
        canvas.accessibilityIdentifier = "map"
        addGestures()
    }

    private static func style(for look: MapLook) -> MapStyle {
        MapStyle(
            isDark: look.isDark, language: TripText.current.language == .turkish ? "tr" : "en",
            trafficKey: look.trafficKey, routeColor: look.routeColor
        )
    }

    private static func camera(_ pose: CameraPose) -> MLNMapCamera {
        MLNMapCamera(
            lookingAtCenter: CLLocationCoordinate2D(pose.center), acrossDistance: pose.distance,
            pitch: pose.pitch, heading: (pose.heading + 360).truncatingRemainder(dividingBy: 360)
        )
    }

    // MARK: Görünüm

    func apply(_ change: (inout MapLook) -> Void) {
        var next = look
        change(&next)
        guard next != look else { return }
        let previous = look
        look = next
        canvas.overrideUserInterfaceStyle = next.isDark ? .dark : .light
        if next.isDark != previous.isDark || next.trafficKey != previous.trafficKey || next.routeColor != previous.routeColor {
            isStyleReady = false
            view.styleJSON = Self.style(for: next).json
        } else {
            showLayers()
        }
        if next.isTilted != previous.isTilted, !next.isNavigating {
            var pose = pose
            pose.pitch = next.isTilted ? 55 : 0
            if next.isTilted { pose.distance = min(pose.distance, 2200) }
            move(to: pose)
        }
    }

    private func showLayers() {
        guard let style = view.style else { return }
        for name in MapStyle.Layer.traffic { style.layer(withIdentifier: name)?.isVisible = look.showsTraffic }
        // Sürerken dükkân adları yolu kalabalıklaştırır; yalnızca benzinlik ve otopark kalır.
        for name in MapStyle.Layer.places { style.layer(withIdentifier: name)?.isVisible = !look.isNavigating }
    }

    /// Panelin kapladığı yükseklik
    var panelHeight: CGFloat = 0 { didSet { updateMargins() } }

    /// Navigasyonda imleç ekranın alt yarısında durur; önündeki yol daha uzun görünür.
    var looksAhead = false { didSet { updateMargins() } }

    private func updateMargins() {
        let height = canvas.bounds.height
        let top = looksAhead ? min(height * 0.36, max(0, height - panelHeight - 320)) : 0
        let next = UIEdgeInsets(top: top, left: 0, bottom: panelHeight, right: 0)
        guard margins != next else { return }
        margins = next
        // Takipte kenarlar kare kare kayar; kart açılınca imleç zıplamaz.
        // Kenar değişince MapLibre süren hareketi keser; hareket yeni kenarlarla baştan başlar.
        if !isFollowing {
            view.contentInset = next
            flight?()
        }
    }

    private func easeMargins() {
        let now = view.contentInset
        guard now != margins else { return }
        func step(_ from: CGFloat, _ to: CGFloat) -> CGFloat { abs(to - from) < 0.5 ? to : from + (to - from) * 0.13 }
        view.contentInset = UIEdgeInsets(top: step(now.top, margins.top), left: 0, bottom: step(now.bottom, margins.bottom), right: 0)
    }

    // MARK: Kamera

    /// Kameranın o anki duruşu
    var pose: CameraPose {
        let camera = view.camera
        return CameraPose(center: Coordinate(camera.centerCoordinate), distance: camera.viewingDistance, pitch: camera.pitch, heading: camera.heading)
    }

    var center: Coordinate { Coordinate(view.centerCoordinate) }

    private func move(to pose: CameraPose, duration: TimeInterval = 0.7) {
        fly { [view] done in
            view.setCamera(
                Self.camera(pose), withDuration: UIAccessibility.isReduceMotionEnabled ? 0 : duration,
                animationTimingFunction: CAMediaTimingFunction(controlPoints: 0.22, 0.8, 0.24, 1), completionHandler: done
            )
        }
    }

    /// Kamera hareketini başlatır. Yalnızca son başlatılanın bitişi hareketi bitirir.
    private func fly(_ move: @escaping (@escaping () -> Void) -> Void) {
        flight = { [weak self] in
            guard let self else { return }
            flightID += 1
            let id = flightID
            move { [weak self] in
                MainActor.assumeIsolated {
                    guard let self, self.flightID == id else { return }
                    self.flight = nil
                    let c = self.view.camera
                    self.log.info("KAMERA \(c.centerCoordinate.latitude) \(c.centerCoordinate.longitude) \(c.viewingDistance) yakınlık \(self.view.zoomLevel)")
                }
            }
        }
        flight?()
    }

    private func stopFlight() {
        flight = nil
        flightID += 1
    }

    func show(_ coordinate: Coordinate, distance: Double = 1500) {
        tracking = .none
        move(to: CameraPose(center: coordinate, distance: distance, pitch: look.isTilted ? 50 : 0, heading: 0))
    }

    func faceNorth() {
        if tracking == .heading { tracking = .follow }
        var next = pose
        next.heading = 0
        move(to: next, duration: 0.4)
    }

    /// Bütün noktaları panel ve üst kart arasındaki boş alana sığdırır.
    func fit(_ coordinates: [Coordinate], padding: UIEdgeInsets) {
        guard let first = coordinates.first else { return }
        tracking = .none
        isFollowing = false
        if view.contentInset != margins { view.contentInset = margins }
        // Uzun rotada on binlerce nokta olur; yalnızca uçları hesaba katılır.
        var south = first.latitude, north = south, west = first.longitude, east = west
        for c in coordinates {
            south = min(south, c.latitude)
            north = max(north, c.latitude)
            west = min(west, c.longitude)
            east = max(east, c.longitude)
        }
        // Yakın iki nokta haritayı kapı önüne kadar büyütmesin.
        let least = 0.0015
        if north - south < least, east - west < least {
            south -= least / 2; north += least / 2; west -= least / 2; east += least / 2
        }
        if view.camera.pitch > 0 {
            let flat = view.camera
            flat.pitch = 0
            view.camera = flat
        }
        let corners = [
            CLLocationCoordinate2D(latitude: south, longitude: west), CLLocationCoordinate2D(latitude: north, longitude: west),
            CLLocationCoordinate2D(latitude: north, longitude: east), CLLocationCoordinate2D(latitude: south, longitude: east)
        ]
        fly { [view] done in
            view.setVisibleCoordinates(
                corners, count: UInt(corners.count), edgePadding: padding, direction: 0,
                duration: UIAccessibility.isReduceMotionEnabled ? 0 : 0.7,
                animationTimingFunction: CAMediaTimingFunction(controlPoints: 0.22, 0.8, 0.24, 1), completionHandler: done
            )
        }
    }

    // MARK: Konum

    func track(_ mode: Tracking) {
        tracking = mode
        flyToUser()
    }

    private func flyToUser() {
        guard tracking != .none, puck == nil, let user else { return }
        var next = pose
        next.center = user
        if next.distance > 5000 || next.distance < 300 { next.distance = 1700 }
        next.heading = tracking == .heading ? userHeading ?? next.heading : 0
        next.pitch = tracking == .heading ? 45 : look.isTilted ? 50 : 0
        turnedHeading = HeadingSmoother(value: next.heading)
        move(to: next)
    }

    /// Yeni ölçüm: nokta eski yerinden yenisine süzülür, izleniyorsa harita da onunla gelir.
    func setUser(_ coordinate: Coordinate) {
        let previous = user
        user = coordinate
        guard puck == nil else { return }
        guard let previous, dot.superview != nil, previous.distance(to: coordinate) < 400, !UIAccessibility.isReduceMotionEnabled else {
            dot.coordinate = coordinate
            board.add(dot)
            if tracking != .none { flyToUser() }
            return
        }
        glide(from: dot.coordinate, to: coordinate)
    }

    private func glide(from: Coordinate, to: Coordinate) {
        var start: TimeInterval?
        var last: TimeInterval?
        glideClock.onFrame = { [weak self] now in
            guard let self else { return }
            let begin = start ?? now
            start = begin
            let t = min(1, (now - begin) / 0.9), dt = min(0.1, now - (last ?? now))
            last = now
            self.dot.coordinate = Coordinate(
                latitude: from.latitude + (to.latitude - from.latitude) * t, longitude: from.longitude + (to.longitude - from.longitude) * t
            )
            if self.tracking != .none, !self.isFlying {
                var pose = self.pose
                pose.center = self.dot.coordinate
                if self.tracking == .heading, let heading = self.userHeading { pose.heading = self.turnedHeading.advance(toward: heading, dt: dt) }
                self.view.camera = Self.camera(pose)
            }
            self.board.layoutPins()
            // Pusulayla dönen harita telefon döndükçe de döner.
            if t >= 1, self.tracking != .heading { self.glideClock.stop() }
        }
        glideClock.start()
    }

    func setUserHeading(_ heading: Double?) {
        userHeading = heading
        orientUserDot()
    }

    private func orientUserDot() {
        guard puck == nil else { return }
        dot.orient(heading: userHeading.map { $0 - view.camera.heading })
    }

    /// Navigasyon imlecini gösterir; `nil` gezinme moduna döner.
    func setPuck(_ coordinate: Coordinate?, style: PuckPin.Style = .arrow) {
        puck?.removeFromSuperview()
        puck = nil
        if let coordinate {
            tracking = .none
            stopFlight()
            glideClock.stop()
            dot.removeFromSuperview()
            let puck = PuckPin(style: style)
            puck.coordinate = coordinate
            self.puck = puck
            board.add(puck)
        } else {
            isFollowing = false
            setStreet(nil)
            showTurn(at: nil, name: nil)
            if let user {
                dot.coordinate = user
                board.add(dot)
            }
            view.contentInset = margins
        }
    }

    /// Navigasyonun her karesinde çağrılır: imleci taşır, verilirse kamerayı da götürür.
    func follow(puck position: Coordinate, heading: Double, camera pose: CameraPose?) {
        guard let puck else { return }
        puck.coordinate = position
        street?.coordinate = position
        isFollowing = pose != nil
        if let pose {
            easeMargins()
            view.camera = Self.camera(pose)
        }
        let camera = view.camera
        puck.orient(heading: heading - camera.heading, pitch: camera.pitch)
        board.layoutPins()
    }

    /// İmlecin altında, üzerinde olduğumuz cadde
    func setStreet(_ name: String?) {
        guard street?.text != name else { return }
        street?.removeFromSuperview()
        street = nil
        guard let name, let puck else { return }
        let label = LabelPin(text: name, role: .street)
        label.coordinate = puck.coordinate
        street = label
        board.add(label)
    }

    /// Sıradaki dönüşün üstünde girilecek yolun adı
    func showTurn(at coordinate: Coordinate?, name: String?) {
        if let coordinate, let name, let turn, turn.text == name, turn.coordinate == coordinate { return }
        turn?.removeFromSuperview()
        turn = nil
        guard let coordinate, let name else { return }
        let label = LabelPin(text: name, role: .turn)
        label.coordinate = coordinate
        turn = label
        board.add(label)
    }

    // MARK: Kaynaklar

    private func line(_ points: [Coordinate], _ attributes: [String: Any] = [:]) -> MLNPolylineFeature {
        let coordinates = points.map { CLLocationCoordinate2D($0) }
        let feature = MLNPolylineFeature(coordinates: coordinates, count: UInt(coordinates.count))
        feature.attributes = attributes
        return feature
    }

    private func set(_ source: String, _ lines: [MLNPolylineFeature]) {
        if lines.isEmpty, content[source] == nil { return }
        content[source] = lines.isEmpty ? nil : lines
        if isStyleReady { upload(source) }
    }

    private func upload(_ source: String) {
        guard let source = view.style?.source(withIdentifier: source) as? MLNShapeSource else { return }
        source.shape = MLNShapeCollectionFeature(shapes: content[source.identifier] ?? [])
    }

    // MARK: Rotalar

    /// Rotaları çizer. Seçili olan üstte ve belirgin, diğerleri soluktur.
    func show(_ lines: [RouteLine], animated: Bool = false) {
        clearRoutes()
        routes = lines.filter { !$0.isSelected } + lines.filter(\.isSelected)
        guard let selected else { return }
        set(MapStyle.Source.alternates, routes.flatMap { $0.isSelected ? [] : $0.parts }.map { line($0) })
        if selected.route.mode == .walking {
            set(MapStyle.Source.dots, [line(selected.route.path.coordinates)])
        } else if animated, !UIAccessibility.isReduceMotionEnabled {
            return draw(selected)
        } else {
            drawWhole(selected.route)
        }
        placeBalloons()
    }

    private var selected: RouteLine? { routes.last { $0.isSelected } }

    private func drawWhole(_ route: Route) {
        set(MapStyle.Source.routeFar, [line(route.path.coordinates)])
        set(MapStyle.Source.jams, jams(route.congestion, on: route.path, from: 0))
    }

    private func jams(_ congestion: [Congestion], on path: RoutePath, from start: Double) -> [MLNPolylineFeature] {
        congestion.filter { $0.range.upperBound > start + 5 }.map {
            line(path.slice(from: max(start, $0.range.lowerBound), to: $0.range.upperBound), ["level": $0.level.rawValue])
        }
    }

    func clearRoutes() {
        drawClock.stop()
        isDrawing = false
        for source in MapStyle.Source.all { set(source, []) }
        for balloon in balloons { balloon.removeFromSuperview() }
        routes = []
        guidance = nil
        balloons = []
    }

    /// Rota çizgisi başlangıçtan varışa doğru akarak belirir. Akarken seyrek noktalar yeter.
    private func draw(_ selected: RouteLine) {
        isDrawing = true
        let path = selected.route.path
        let sketch = RoutePath((0...240).map { path.coordinate(at: path.length * Double($0) / 240) })
        var start: TimeInterval?
        drawClock.onFrame = { [weak self] now in
            guard let self else { return }
            let begin = start ?? now
            start = begin
            let t = min(1, (now - begin) / 0.75)
            if t < 1 {
                let eased = 1 - pow(1 - t, 3)
                if eased > 0.01 { self.set(MapStyle.Source.routeNear, [self.line(sketch.slice(from: 0, to: sketch.length * eased))]) }
            } else {
                self.drawClock.stop()
                self.isDrawing = false
                self.drawWhole(selected.route)
                self.set(MapStyle.Source.routeNear, [])
                self.placeBalloons()
            }
        }
        drawClock.start()
    }

    /// Sürerken çizilen yol. İlerledikçe yalnızca imlecin önündeki kısa parça yenilenir;
    /// beş yüz kilometrelik yolda da iş artmaz.
    private struct Guidance {
        let route: Route
        var nearEnd = 0.0
        var jamStart = 0.0
        static let chunk = 1500.0
    }

    func showGuidance(along route: Route) {
        clearRoutes()
        if route.mode == .walking {
            set(MapStyle.Source.dots, [line(route.path.coordinates)])
            return
        }
        guidance = Guidance(route: route)
        set(MapStyle.Source.jams, jams(route.congestion, on: route.path, from: 0))
        trimGuidance(at: 0)
    }

    /// Gidilen kısmı çizgiden siler.
    func trimGuidance(at traveled: Double) {
        guard var state = guidance else { return }
        let path = state.route.path
        if traveled >= state.nearEnd - 30 {
            state.nearEnd = min(path.length, traveled + Guidance.chunk)
            set(MapStyle.Source.routeFar, state.nearEnd < path.length ? [line(path.slice(from: state.nearEnd, to: path.length))] : [])
        }
        set(MapStyle.Source.routeNear, traveled < state.nearEnd ? [line(path.slice(from: traveled, to: state.nearEnd))] : [])
        if state.route.congestion.contains(where: { $0.range.lowerBound < traveled && $0.range.upperBound > state.jamStart }) {
            set(MapStyle.Source.jams, jams(state.route.congestion, on: path, from: traveled))
            state.jamStart = traveled
        }
        guidance = state
    }

    /// Toplu taşıma: her hat kendi renginde, yürüyüşler noktalı
    func show(transit plan: TransitPlan) {
        clearRoutes()
        set(MapStyle.Source.transit, plan.rides.map { line($0.path, ["color": "#" + $0.lineColor]) })
        set(MapStyle.Source.dots, plan.legs.filter { $0.vehicle == .walk }.map { line($0.path) })
    }

    /// Süre balonlarını yerleştirir. Harita durunca yinelenir: yakınlaştırınca ya da kaydırınca her balon,
    /// yolunun ekranda göründüğü yere taşınır. Yeri hâlâ uygun olan balon kıpırdamaz.
    private func placeBalloons() {
        guard !routes.isEmpty, !isDrawing, !isMoving else { return }
        let lines = Array(routes.reversed())   // seçili olan önce
        let bounds = view.visibleCoordinateBounds
        func isVisible(_ c: Coordinate) -> Bool {
            c.latitude > bounds.sw.latitude && c.latitude < bounds.ne.latitude && c.longitude > bounds.sw.longitude && c.longitude < bounds.ne.longitude
        }
        let samples = lines.map { $0.samples(where: isVisible) }
        let paths = samples.map { $0.map(board.point) }

        let bottom = canvas.bounds.height - margins.bottom   // panelin üst kenarı
        let top = canvas.safeAreaInsets.top + 52
        let area = CGRect(x: 10, y: top, width: canvas.bounds.width - 20, height: max(0, bottom - 28 - top))
        // Sağ alttaki düğmeler, varış ve başlangıç işaretleri
        var taken = [CGRect(x: canvas.bounds.width - 80, y: bottom - 136, width: 80, height: 136), CGRect(x: 0, y: 0, width: 80, height: top + 64)]
        taken += markers.map(\.frame)
        if let start = routes.first?.route.path.coordinates.first {
            let point = board.point(start)
            taken.append(CGRect(x: point.x - 20, y: point.y - 20, width: 40, height: 40))
        }

        var next: [RouteBalloon] = []
        for (index, line) in lines.enumerated() {
            let size = RouteBalloon.size(line.label, isSelected: line.isSelected)
            func isFree(_ frame: CGRect) -> Bool { area.contains(frame) && !taken.contains { $0.intersects(frame) } }
            let current = balloons.first { $0.routeID == line.route.id }
            if let current, case let frame = current.corner.frame(tip: board.point(current.coordinate), size: size), isFree(frame) {
                next.append(current)
                taken.append(frame.insetBy(dx: -6, dy: -6))
                continue
            }
            let others = paths.enumerated().flatMap { $0.offset == index ? [] : $0.element }
            guard let spot = BalloonLayout.place(size: size, along: paths[index], others: others, in: area, avoiding: taken) else { continue }
            let balloon = RouteBalloon(routeID: line.route.id, text: line.label, isSelected: line.isSelected, corner: spot.corner)
            balloon.coordinate = samples[index][spot.index]
            balloon.onTap = { [weak self] in self?.onSelectRoute(line.route.id) }
            next.append(balloon)
            taken.append(spot.frame.insetBy(dx: -6, dy: -6))
        }
        for old in balloons where !next.contains(old) { old.removeFromSuperview() }
        for new in next where !balloons.contains(new) {
            board.add(new)
            new.alpha = 0
            UIView.animate(withDuration: 0.25) { new.alpha = 1 }
        }
        balloons = next
    }

    // MARK: Yer işaretleri

    private func setMarkers(_ next: [PlacePin]) {
        for marker in markers { marker.removeFromSuperview() }
        markers = next
        for marker in next { board.add(marker) }
    }

    func show(places: [Place], selected: Place.ID? = nil) {
        setMarkers(places.map { place in
            let pin = PlacePin(place, role: place.id == selected ? .selected : .result)
            if place.id != selected { pin.onTap = { [weak self] in self?.onSelectPlace(place) } }
            return pin
        })
    }

    func showEndpoints(origin: Coordinate?, destination: Place, stops: [Coordinate] = []) {
        let rings = ([origin].compactMap { $0 } + stops).map { PlacePin(Place(name: "", address: "", coordinate: $0), role: .origin) }
        setMarkers(rings + [PlacePin(destination, role: .destination)])
    }

    func clearPlaces() { setMarkers([]) }

    /// Kazalar, radarlar ve kullanıcının kendi işaretleri
    func show(alerts: [RoadAlert]) {
        guard alertPins.map(\.alert) != alerts else { return }
        for pin in alertPins { pin.removeFromSuperview() }
        alertPins = alerts.map(AlertPin.init)
        for pin in alertPins { board.add(pin) }
    }

    // MARK: Dokunuşlar

    private func addGestures() {
        let press = UILongPressGestureRecognizer(target: self, action: #selector(longPress(_:)))
        press.minimumPressDuration = 0.45
        view.addGestureRecognizer(press)

        let tap = UITapGestureRecognizer(target: self, action: #selector(tapped(_:)))
        tap.delegate = self
        for case let other as UITapGestureRecognizer in view.gestureRecognizers ?? [] where other.numberOfTapsRequired == 2 {
            tap.require(toFail: other)
        }
        view.addGestureRecognizer(tap)

        for recognizer in [
            UIPanGestureRecognizer(target: self, action: #selector(touched(_:))),
            UIPinchGestureRecognizer(target: self, action: #selector(touched(_:))),
            UIRotationGestureRecognizer(target: self, action: #selector(touched(_:)))
        ] {
            recognizer.delegate = self
            recognizer.cancelsTouchesInView = false
            view.addGestureRecognizer(recognizer)
        }
    }

    @objc private func longPress(_ press: UILongPressGestureRecognizer) {
        guard press.state == .began else { return }
        onLongPress(Coordinate(view.convert(press.location(in: view), toCoordinateFrom: view)))
    }

    @objc private func touched(_ recognizer: UIGestureRecognizer) {
        guard recognizer.state == .began else { return }
        tracking = .none
        isFollowing = false
        stopFlight()
        onGesture()
    }

    @objc private func tapped(_ tap: UITapGestureRecognizer) {
        let point = tap.location(in: view)
        if routes.isEmpty { selectFeature(at: point) } else { selectRoute(at: point) }
    }

    /// Haritadaki bir yerin simgesi ya da adı
    private func selectFeature(at point: CGPoint) {
        let layers = Set(MapStyle.Layer.places + [MapStyle.Layer.roadside])
        let area = CGRect(x: point.x - 14, y: point.y - 14, width: 28, height: 28)
        let found = view.visibleFeatures(in: area, styleLayerIdentifiers: layers)
        for feature in found {
            guard let name = (feature.attribute(forKey: "name:tr") ?? feature.attribute(forKey: "name")) as? String else { continue }
            let category = PlaceCategory(
                mapClass: feature.attribute(forKey: "class") as? String, subclass: feature.attribute(forKey: "subclass") as? String
            )
            return onSelectFeature(Place(name: name, address: "", coordinate: Coordinate(feature.coordinate), category: category))
        }
    }

    /// Soluk rotaya dokununca o rota seçilir.
    private func selectRoute(at point: CGPoint) {
        guard routes.count > 1 else { return }
        let coordinate = Coordinate(view.convert(point, toCoordinateFrom: view))
        let edge = Coordinate(view.convert(CGPoint(x: point.x + 24, y: point.y), toCoordinateFrom: view))
        let reach = coordinate.distance(to: edge)
        func lateral(_ line: RouteLine) -> Double { line.route.path.project(coordinate)?.lateral ?? .infinity }
        // Ortak yola dokunmak seçimi değiştirmez.
        if let selected, lateral(selected) <= reach { return }
        let nearest = routes.map { ($0.route.id, lateral($0)) }.min { $0.1 < $1.1 }
        if let nearest, nearest.1 <= reach { onSelectRoute(nearest.0) }
    }
}

/// Harita ve işaretler. SwiftUI ilk anda sıfır boy verir; harita o boyda yakınlık hesaplayamaz, bu yüzden beklenir.
final class Canvas: UIView {
    var onResize: () -> Void = {}

    override func layoutSubviews() {
        super.layoutSubviews()
        guard bounds.width > 0, bounds.height > 0, subviews.first?.frame != bounds else { return }
        for view in subviews { view.frame = bounds }
        onResize()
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

    /// Rotanın görünen bölümünden eşit aralıklı noktalar
    func samples(where isVisible: (Coordinate) -> Bool, count: Int = 64) -> [Coordinate] {
        let points = route.path.coordinates, offsets = route.path.offsets
        guard let first = points.firstIndex(where: isVisible), let last = points.lastIndex(where: isVisible) else { return [] }
        let start = offsets[max(0, first - 1)], end = offsets[min(offsets.count - 1, last + 1)]
        return (0..<count).map { route.path.coordinate(at: start + (end - start) * Double($0) / Double(count - 1)) }
    }
}

// MARK: - MLNMapViewDelegate

extension MapController: MLNMapViewDelegate {
    func mapView(_ mapView: MLNMapView, didFinishLoading style: MLNStyle) {
        for name in MapStyle.placeClasses { style.setImage(PlaceIcon.image(for: name, isDark: look.isDark), forName: MapStyle.iconName(for: name)) }
        isStyleReady = true
        for source in content.keys { upload(source) }
        showLayers()
    }

    func mapView(_ mapView: MLNMapView, regionWillChangeAnimated animated: Bool) {
        isMoving = true
    }

    func mapViewRegionIsChanging(_ mapView: MLNMapView) {
        guard !isFollowing else { return }
        board.layoutPins()
        if userHeading != nil { orientUserDot() }
        onRotate(mapView.direction)
    }

    func mapView(_ mapView: MLNMapView, regionDidChangeAnimated animated: Bool) {
        isMoving = false
        guard !isFollowing else { return }
        board.layoutPins()
        orientUserDot()
        placeBalloons()
        onRotate(mapView.direction)
        onSettle(center)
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

    func makeUIView(context: Context) -> UIView { controller.canvas }
    func updateUIView(_ view: UIView, context: Context) {}
}
