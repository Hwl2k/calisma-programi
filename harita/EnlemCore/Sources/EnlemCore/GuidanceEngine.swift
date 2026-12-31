import Foundation

/// Tek bir konum ölçümü.
public struct LocationSample: Hashable, Sendable {
    public var coordinate: Coordinate
    /// Yatay hata payı (metre)
    public var accuracy: Double
    /// Hız (m/sn); bilinmiyorsa nil
    public var speed: Double?
    /// Gidiş yönü (derece); bilinmiyorsa nil
    public var course: Double?
    /// Saniye; yalnızca farkları kullanılır
    public var time: TimeInterval

    public init(coordinate: Coordinate, accuracy: Double, speed: Double? = nil, course: Double? = nil, time: TimeInterval) {
        self.coordinate = coordinate
        self.accuracy = accuracy
        self.speed = speed
        self.course = course
        self.time = time
    }
}

/// Konum ölçümlerini rotayla eşleştirir: nerede olduğumuz, sıradaki dönüş, kalan yol ve süre,
/// ne zaman konuşulacağı, rotadan çıkılıp çıkılmadığı ve varış.
///
/// Saf bir değer türüdür; aynı ölçümler hep aynı sonucu verir. Bu yüzden arabaya binmeden test edilir.
public struct GuidanceEngine: Sendable {
    public struct Progress: Hashable, Sendable {
        /// Rota üzerinde gidilen yol (metre)
        public var traveled: Double
        public var remaining: Double
        public var remainingTime: TimeInterval
        /// Sıradaki manevranın `route.steps` içindeki sırası
        public var stepIndex: Int
        public var distanceToManeuver: Double
        public var isOffRoute: Bool
        public var hasArrived: Bool
    }

    public enum Stage: Int, Hashable, Sendable, Comparable {
        case early, prepare, now
        public static func < (a: Stage, b: Stage) -> Bool { a.rawValue < b.rawValue }
    }

    public enum Event: Hashable, Sendable {
        /// Manevraya yaklaşıldı; `distance` metre kaldı.
        case approach(step: Int, stage: Stage, distance: Double)
        case offRoute
        case arrived
    }

    public let route: Route
    public private(set) var progress: Progress

    /// Trafiğe göre güncellenen hız ölçüsü: kalan her metre için saniye.
    private var pace: Double
    private var announced: [Int: Stage] = [:]
    private var lastTime: TimeInterval?
    private var offRouteSince: TimeInterval?
    private var offRouteCount = 0
    private var wrongWaySince: TimeInterval?

    public init(route: Route) {
        self.route = route
        let length = max(route.path.length, 1)
        pace = route.travelTime / length
        progress = Progress(
            traveled: 0, remaining: route.path.length, remainingTime: route.travelTime,
            stepIndex: 0, distanceToManeuver: 0, isOffRoute: false, hasArrived: false
        )
        moveToStep(at: 0)
    }

    /// Canlı trafikten gelen yeni kalan süre.
    public mutating func refresh(remainingTime: TimeInterval) {
        guard progress.remaining > 1 else { return }
        pace = remainingTime / progress.remaining
        progress.remainingTime = remainingTime
    }

    public mutating func update(with sample: LocationSample) -> [Event] {
        guard !progress.hasArrived, sample.accuracy >= 0, sample.accuracy <= 100 else { return [] }
        let elapsed = lastTime.map { max(0, sample.time - $0) } ?? 0
        lastTime = sample.time

        guard let match = match(sample, elapsed: elapsed) else { return [] }
        var events: [Event] = []
        if track(match, sample) {
            if !progress.isOffRoute { events.append(.offRoute) }
            progress.isOffRoute = true
            return events
        }
        guard offRouteSince == nil else { return events }   // emin olana kadar ilerlemeyi dondur

        progress.isOffRoute = false
        // GPS titremesi ilerlemeyi geri götürmesin.
        progress.traveled = max(match.offset, progress.traveled - 15) < progress.traveled
            ? progress.traveled : match.offset
        progress.remaining = max(0, route.path.length - progress.traveled)
        progress.remainingTime = pace * progress.remaining
        moveToStep(at: progress.traveled)

        let nearEnd = route.mode == .walking ? 12.0 : 25.0
        if progress.remaining < nearEnd || (progress.remaining < nearEnd * 2.5 && (sample.speed ?? 0) < 0.8) {
            progress.hasArrived = true
            progress.remainingTime = 0
            events.append(.arrived)
            return events
        }
        if let approach = announcement(speed: sample.speed ?? 0) { events.append(approach) }
        return events
    }

    // MARK: Eşleme

    /// Önce beklenen aralıkta arar; paralel yol ya da kavşak dolanması ilerlemeyi sıçratmaz.
    private func match(_ sample: LocationSample, elapsed: Double) -> RoutePath.Projection? {
        let reach = max(150, (sample.speed ?? 15) * max(elapsed, 1) * 2.5 + sample.accuracy)
        let near = route.path.project(
            sample.coordinate,
            in: max(0, progress.traveled - 60)...(progress.traveled + reach)
        )
        if let near, near.lateral <= tolerance(for: sample) { return near }
        // Bulunamadıysa sürücü kestirme yapmış olabilir: rotanın kalanına bak.
        guard let far = route.path.project(sample.coordinate, in: progress.traveled...max(progress.traveled, route.path.length)) else {
            return near
        }
        guard let near else { return far }
        return far.lateral < near.lateral * 0.5 ? far : near
    }

    private func tolerance(for sample: LocationSample) -> Double {
        let base: Double = route.mode == .driving ? 32 : 24
        return base + min(sample.accuracy, 60)
    }

    /// Rotadan çıkıldıysa true. Tek bir hatalı ölçüm yetmez: birkaç saniye ve en az üç ölçüm gerekir.
    private mutating func track(_ match: RoutePath.Projection, _ sample: LocationSample) -> Bool {
        if match.lateral > tolerance(for: sample) {
            offRouteSince = offRouteSince ?? sample.time
            offRouteCount += 1
            if offRouteCount >= 3, sample.time - (offRouteSince ?? sample.time) >= 3 { return true }
        } else {
            offRouteSince = nil
            offRouteCount = 0
        }

        // Yolun üstünde ama ters yöne gidiliyor (örneğin karşı şerit).
        if let course = sample.course, (sample.speed ?? 0) > 3,
           abs(Heading.delta(from: route.path.bearing(at: match.offset), to: course)) > 125 {
            wrongWaySince = wrongWaySince ?? sample.time
            if sample.time - (wrongWaySince ?? sample.time) >= 6 { return true }
        } else {
            wrongWaySince = nil
        }
        return false
    }

    // MARK: Adımlar ve anonslar

    private mutating func moveToStep(at traveled: Double) {
        let steps = route.steps
        guard !steps.isEmpty else {
            progress.distanceToManeuver = progress.remaining
            return
        }
        var index = progress.stepIndex
        // Manevra noktası geçildikten birkaç metre sonra sıradakine geçilir.
        while index < steps.count - 1, steps[index].offset <= traveled + 4 { index += 1 }
        progress.stepIndex = index
        progress.distanceToManeuver = max(0, steps[index].offset - traveled)
    }

    /// Hıza göre konuşma uzaklıkları: 110 km/sa'te 600 m, 30 km/sa'te 130 m önceden hazırlatır.
    static func thresholds(speed: Double, mode: TravelMode) -> (early: Double, prepare: Double, now: Double) {
        guard mode == .driving else { return (0, mode == .walking ? 40 : 90, mode == .walking ? 12 : 25) }
        let v = max(speed, 8)
        return (min(2000, max(700, v * 65)), min(700, max(130, v * 18)), min(150, v * 3.5 + 12))
    }

    private mutating func announcement(speed: Double) -> Event? {
        let index = progress.stepIndex
        guard route.steps.indices.contains(index), !route.steps[index].instruction.isEmpty else { return nil }
        let distance = progress.distanceToManeuver
        let limit = Self.thresholds(speed: speed, mode: route.mode)
        let stage: Stage
        if distance <= limit.now {
            stage = .now
        } else if distance <= limit.prepare {
            stage = .prepare
        } else if distance <= limit.early {
            stage = .early
        } else {
            return nil
        }
        if let done = announced[index], done >= stage { return nil }
        announced[index] = stage
        // Uzak uyarı, hemen ardından gelecek "hazırlan" uyarısıyla üst üste binmesin.
        if stage == .early, distance < limit.prepare * 1.6 { return nil }
        return .approach(step: index, stage: stage, distance: distance)
    }
}
