import EnlemCore
import MapKit
import Observation
import UIKit

/// Süren bir navigasyon: konumu rotaya oturtur, kamerayı her karede götürür, konuşur,
/// rotadan çıkılınca yenisini bulur ve canlı trafiği izler.
///
/// Ekran yalnızca yazısı gerçekten değişince yenilenir. Kare başına yapılan tek iş
/// imleç ile kamerayı taşımaktır.
@Observable
final class NavigationSession {
    struct Banner: Equatable {
        var distance: Measure
        var instruction: String
        var sign: SignText
        var maneuver: Maneuver
        /// İlk dönüşün hemen ardından gelen ikinci dönüş
        var following: Maneuver?
    }

    struct Offer: Equatable {
        var route: Route
        var saving: TimeInterval
    }

    enum CameraMode { case follow, overview, free }

    let destination: Place
    let isPreview: Bool
    private(set) var route: Route
    private(set) var banner: Banner?
    private(set) var stepIndex = 0
    private(set) var remaining: Measure
    private(set) var remainingTime: [Measure]
    private(set) var arrival: Date
    private(set) var speed: Int?
    private(set) var camera = CameraMode.follow
    private(set) var isRerouting = false
    private(set) var hasArrived = false
    private(set) var offer: Offer?
    var isMuted: Bool { didSet { voice.isMuted = isMuted } }

    @ObservationIgnored private let map: MapController
    @ObservationIgnored private let location: LocationService
    @ObservationIgnored private let directions: DirectionsService
    @ObservationIgnored private let routing: RoutePreferences
    @ObservationIgnored private let voice = VoiceGuide(languageCode: TripText.voiceLanguage)
    @ObservationIgnored private let text = TripText.current
    @ObservationIgnored private let clock = FrameClock()

    @ObservationIgnored private var engine: GuidanceEngine
    @ObservationIgnored private var recorder: TripRecorder
    @ObservationIgnored private var arrivedAt: Date?
    @ObservationIgnored private var interpolator = ProgressInterpolator()
    @ObservationIgnored private var heading = HeadingSmoother()
    @ObservationIgnored private var altitude = ValueSmoother(value: 700, response: 1.6)
    @ObservationIgnored private var wander: CoordinateSmoother
    @ObservationIgnored private var lastSample: LocationSample?
    @ObservationIgnored private var lastFrame: TimeInterval?
    @ObservationIgnored private var trimmed = 0.0
    @ObservationIgnored private var flight: (from: CameraPose, start: TimeInterval?)?
    @ObservationIgnored private var tasks: [Task<Void, Never>] = []
    @ObservationIgnored private var reroute: Task<Void, Never>?

    init(
        route: Route, destination: Place, isPreview: Bool, isMuted: Bool, routing: RoutePreferences,
        map: MapController, location: LocationService, directions: DirectionsService
    ) {
        self.route = route
        self.destination = destination
        self.isPreview = isPreview
        self.isMuted = isMuted
        self.routing = routing
        self.map = map
        self.location = location
        self.directions = directions
        engine = GuidanceEngine(route: route)
        recorder = TripRecorder(start: .now, planned: route.travelTime)
        wander = CoordinateSmoother(value: route.path.coordinate(at: 0))
        remaining = text.distance(route.path.length)
        remainingTime = text.duration(route.travelTime)
        arrival = .now.addingTimeInterval(route.travelTime)
        voice.isMuted = isMuted
        heading = HeadingSmoother(value: route.path.bearing(at: 0))
    }

    // MARK: Başlangıç ve bitiş

    func start() {
        UIApplication.shared.isIdleTimerDisabled = true
        map.apply { $0.isNavigating = true }
        drawRoute()
        map.setPuck(route.path.coordinate(at: 0))
        map.looksAhead = true
        flight = (map.pose, nil)
        publish(speed: nil)
        voice.say(text.departure(distance: route.distance, duration: route.travelTime), calmly: true)
        clock.onFrame = { [weak self] now in self?.frame(at: now) }
        clock.start()

        if isPreview {
            tasks.append(Task { [weak self] in await self?.runPreview() })
        } else {
            location.setNavigating(true, driving: route.mode == .driving)
            location.onLocation = { [weak self] in self?.receive(LocationSample($0), age: -$0.timestamp.timeIntervalSinceNow) }
            tasks.append(Task { [weak self] in await self?.watchTraffic() })
        }
    }

    func stop() {
        tasks.forEach { $0.cancel() }
        reroute?.cancel()
        clock.stop()
        voice.stop()
        location.onLocation = { _ in }
        if !isPreview { location.setNavigating(false) }
        UIApplication.shared.isIdleTimerDisabled = false
        map.setPuck(nil)
        map.looksAhead = false
        map.apply { $0.isNavigating = false }
    }

    /// Gerçek yolculuğun özeti; önizlemede ve birkaç yüz metrelik yolda yoktur.
    var summary: TripRecord? {
        isPreview ? nil : recorder.record(to: destination.name, at: arrivedAt ?? .now, hasArrived: hasArrived)
    }

    private func drawRoute() {
        trimmed = 0
        map.showGuidance(along: route.path)
        map.showEndpoints(origin: nil, destination: destination)
    }

    // MARK: Ölçümler

    private func receive(_ sample: LocationSample, age: TimeInterval = 0) {
        guard !hasArrived else { return }
        lastSample = sample
        recorder.ingest(sample)
        let events = engine.update(with: sample)
        interpolator.ingest(engine.progress.traveled, speed: sample.speed ?? 0, at: CACurrentMediaTime() - min(max(age, 0), 1))
        publish(speed: sample.speed)
        for event in events { handle(event) }
    }

    private func handle(_ event: GuidanceEngine.Event) {
        switch event {
        case let .approach(step, stage, distance):
            guard !isRerouting else { return }
            // Dönüşün hemen ardından ikincisi geliyorsa ikisi tek cümlede söylenir.
            let next = route.steps.dropFirst(step + 1).first
            let follows = stage == .now && next.map { $0.offset - route.steps[step].offset < 150 && $0.maneuver.kind != .arrive } == true
            voice.say(text.announcement(route.steps[step].instruction, stage: stage, distance: distance, then: follows ? next?.instruction : nil))
        case .offRoute:
            startReroute()
        case .arrived:
            hasArrived = true
            arrivedAt = .now
            offer = nil
            voice.say(text.spoken(route.steps.last?.instruction ?? String(localized: "You have arrived")))
            UIApplication.shared.isIdleTimerDisabled = false
        }
    }

    /// Yalnızca değişen değerleri yazar; aynı değer yazmak bile ekranı yeniden çizdirir.
    private func publish(speed metersPerSecond: Double?) {
        let progress = engine.progress
        if route.steps.indices.contains(progress.stepIndex) {
            let step = route.steps[progress.stepIndex]
            // Sonraki dönüş ancak ilkine yaklaşınca işe yarar.
            let following = progress.distanceToManeuver < 600 ? route.steps.dropFirst(progress.stepIndex + 1).first : nil
            let next = Banner(
                distance: text.distance(progress.distanceToManeuver),
                instruction: step.instruction,
                sign: SignText(step.instruction),
                maneuver: step.maneuver,
                following: following.flatMap { $0.offset - step.offset < 260 && $0.maneuver.kind != .arrive ? $0.maneuver : nil }
            )
            if banner != next { banner = next }
            if stepIndex != progress.stepIndex { stepIndex = progress.stepIndex }
        }
        let distance = text.distance(progress.remaining)
        if remaining != distance { remaining = distance }
        let time = text.duration(progress.remainingTime)
        if remainingTime != time { remainingTime = time }
        let expected = Date.now.addingTimeInterval(progress.remainingTime)
        if abs(expected.timeIntervalSince(arrival)) > 30 { arrival = expected }
        let shown = metersPerSecond.map { Int(($0 * (text.usesMiles ? 2.23694 : 3.6)).rounded()) }
        if speed != shown { speed = shown }
    }

    // MARK: Kare

    private func frame(at now: TimeInterval) {
        let dt = min(max(0, now - (lastFrame ?? now)), 0.1)
        lastFrame = now
        let progress = engine.progress
        let isLost = progress.isOffRoute || isRerouting
        let traveled = interpolator.advance(to: now)

        let position: Coordinate
        let direction: Double
        if isLost, let sample = lastSample {
            position = wander.advance(toward: sample.coordinate, dt: dt)
            direction = heading.advance(toward: sample.course ?? heading.value, dt: dt)
        } else {
            position = route.path.coordinate(at: traveled)
            wander = CoordinateSmoother(value: position)
            direction = heading.advance(toward: route.path.bearing(at: traveled, ahead: max(18, interpolator.velocity * 1.3)), dt: dt)
        }

        let height = altitude.advance(
            toward: FollowCamera.distance(speed: interpolator.velocity, toManeuver: progress.distanceToManeuver, mode: route.mode),
            dt: dt
        )
        var pose = CameraPose(center: position, distance: height, pitch: route.mode == .driving ? 58 : 45, heading: direction)
        if let flight, camera == .follow {
            let start = flight.start ?? now
            self.flight?.start = start
            let t = min(1, (now - start) / 1.1)
            // Yavaş başlar, yavaş biter.
            pose = flight.from.mixed(with: pose, t * t * t * (t * (t * 6 - 15) + 10))
            if t >= 1 { self.flight = nil }
        }
        map.follow(puck: position, heading: direction, camera: camera == .follow ? pose : nil)

        if !isLost, traveled - trimmed > 6 {
            trimmed = traveled
            map.trimGuidance(at: traveled)
        }
    }

    // MARK: Kamera

    func userMovedMap() {
        if camera != .free { camera = .free }
    }

    func recenter() {
        map.looksAhead = true
        flight = (map.pose, nil)
        camera = .follow
    }

    func showOverview() {
        camera = .overview
        map.looksAhead = false
        let rest = route.path.length - engine.progress.traveled
        let points = (0...60).map { route.path.coordinate(at: engine.progress.traveled + rest * Double($0) / 60) }
        map.fit(points, padding: UIEdgeInsets(top: 170, left: 44, bottom: 40, right: 44))
    }

    // MARK: Yeni rota

    private var here: Place? {
        lastSample.map { Place(name: "", address: "", coordinate: $0.coordinate) }
    }

    /// Bağlantı yoksa pes etmez; kullanıcı rotaya kendisi dönerse aramayı bırakır.
    private func startReroute() {
        guard reroute == nil else { return }
        isRerouting = true
        voice.say(String(localized: "Finding a new route"))
        reroute = Task { [weak self] in
            var wait = 2.0
            while !Task.isCancelled, let self, let origin = self.here {
                if let found = try? await self.directions.routes(
                    from: origin, to: self.destination, mode: self.route.mode, preferences: self.routing, alternatives: false
                ).first {
                    self.replaceRoute(with: found)
                    break
                }
                if !self.engine.progress.isOffRoute { break }
                try? await Task.sleep(for: .seconds(wait))
                wait = min(wait * 1.6, 15)
            }
            self?.isRerouting = false
            self?.reroute = nil
        }
    }

    private func replaceRoute(with new: Route) {
        route = new
        engine = GuidanceEngine(route: new)
        interpolator = ProgressInterpolator()
        offer = nil
        drawRoute()
        if let lastSample { receive(lastSample) }
        if camera == .overview { showOverview() }
    }

    func acceptOffer() {
        guard let offer else { return }
        replaceRoute(with: offer.route)
        voice.say(String(localized: "Switched to the faster route"))
    }

    func dismissOffer() {
        offer = nil
    }

    // MARK: Canlı trafik

    /// İki dakikada bir güncel süreyi alır. Belirgin biçimde hızlı bir yol açılmışsa önerir.
    private func watchTraffic() async {
        while !Task.isCancelled {
            try? await Task.sleep(for: .seconds(120))
            guard !Task.isCancelled, !hasArrived, !isRerouting, let origin = here else { continue }
            let current = route
            guard let found = try? await directions.routes(from: origin, to: destination, mode: current.mode, preferences: routing) else { continue }
            let shared = await Self.overlaps(of: found, with: current, from: engine.progress.traveled)
            // Beklerken rota değişmiş ya da varılmış olabilir.
            guard !Task.isCancelled, !hasArrived, !isRerouting, route.id == current.id else { continue }
            if let same = shared.indices.max(by: { shared[$0] < shared[$1] }), shared[same] > 0.9 {
                engine.refresh(remainingTime: found[same].travelTime)
                publish(speed: lastSample?.speed)
            }
            if let best = found.first, shared[0] < 0.85,
               let saving = RerouteAdvice.saving(remaining: engine.progress.remainingTime, alternative: best.travelTime) {
                if offer == nil {
                    voice.say(String(localized: "A faster route is open. It saves \(text.spokenDuration(saving))."), calmly: true)
                }
                offer = Offer(route: best, saving: saving)
            } else {
                offer = nil
            }
        }
    }

    /// Her seçeneğin kalan yolla ne kadar örtüştüğü. Uzun rotada binlerce nokta karşılaştırılır; arka planda yapılır.
    @concurrent
    private static func overlaps(of routes: [Route], with current: Route, from offset: Double) async -> [Double] {
        routes.map { current.path.overlap(with: $0.path, from: offset) }
    }

    // MARK: Önizleme

    /// Rotayı yola çıkmadan izletir.
    private func runPreview() async {
        var simulator = RouteSimulator(route: route)
        let tick = 0.2
        while !Task.isCancelled, !hasArrived {
            receive(simulator.advance(by: tick))
            try? await Task.sleep(for: .seconds(tick))
        }
    }
}
