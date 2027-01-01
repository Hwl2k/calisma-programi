import EnlemCore
import Observation
import UIKit

/// Varışa giden yollar, trafiğin eklediği süre ve en iyi çıkış saati.
@Observable
final class RoutePlanner {
    enum Phase: Equatable {
        case loading, ready
        /// Başlangıç bilinmiyor: konum kapalı ya da henüz bulunamadı
        case needsOrigin
        case failed(String)
    }

    let destination: Place
    /// nil: bulunduğum yer
    private(set) var origin: Place?
    private(set) var mode: TravelMode
    private(set) var phase = Phase.loading
    private(set) var routes: [Route] = []
    private(set) var selectedID: Route.ID?
    /// Toplu taşıma seçenekleri
    private(set) var plans: [TransitPlan] = []
    private(set) var selectedPlanID: TransitPlan.ID?
    /// Her yolculuk biçiminin en kısa süresi
    private(set) var times: [TravelMode: TimeInterval] = [:]
    private(set) var departures: DeparturePlan?
    private(set) var isPlanningDepartures = false

    @ObservationIgnored private let map: MapController
    @ObservationIgnored private let directions: DirectionsService
    @ObservationIgnored private let here: () -> Place?
    @ObservationIgnored private var work: Task<Void, Never>?
    @ObservationIgnored private var others: Task<Void, Never>?
    @ObservationIgnored private var cachedRoutes: [TravelMode: [Route]] = [:]
    @ObservationIgnored private var cachedPlans: [TransitPlan] = []
    @ObservationIgnored private var comparison = Comparison()

    /// Seçeneklerin birbirinden ayrıldığı yerler: haritada yalnızca bu parçalar çizilir.
    private nonisolated struct Comparison: Sendable {
        nonisolated struct Pair: Hashable { let route: Route.ID, other: Route.ID }
        var parts: [Pair: [[Coordinate]]] = [:]
    }

    init(destination: Place, mode: TravelMode?, map: MapController, directions: DirectionsService, here: @escaping () -> Place?) {
        self.destination = destination
        self.map = map
        self.directions = directions
        self.here = here
        // Yakın yere arabayla gitmek önerilmez.
        let distance = here().map { $0.coordinate.distance(to: destination.coordinate) } ?? .infinity
        self.mode = mode ?? (distance < 900 ? .walking : .driving)
    }

    var selected: Route? { routes.first { $0.id == selectedID } }

    var start: Place? { origin ?? here() }

    var selectedPlan: TransitPlan? { plans.first { $0.id == selectedPlanID } }

    func estimate(for route: Route) -> TravelEstimate? {
        route.freeFlowTime.map { TravelEstimate(travelTime: route.travelTime, freeFlowTime: $0) }
    }

    func setOrigin(_ place: Place?) {
        origin = place
        cachedRoutes = [:]
        cachedPlans = []
        times = [:]
        load()
    }

    func setMode(_ mode: TravelMode) {
        guard mode != self.mode else { return }
        self.mode = mode
        load()
    }

    func select(_ id: Route.ID) {
        guard id != selectedID, routes.contains(where: { $0.id == id }) else { return }
        selectedID = id
        draw(animated: false)
    }

    func selectPlan(_ id: TransitPlan.ID) {
        guard id != selectedPlanID else { return }
        selectedPlanID = id
        drawPlan()
    }

    func cancel() {
        work?.cancel()
        others?.cancel()
    }

    func load() {
        work?.cancel()
        others?.cancel()
        routes = []
        plans = []
        selectedID = nil
        selectedPlanID = nil
        departures = nil
        isPlanningDepartures = false
        map.clearRoutes()
        guard let start else {
            phase = .needsOrigin
            map.showEndpoints(origin: nil, destination: destination)
            return
        }
        phase = .loading
        map.showEndpoints(origin: origin?.coordinate, destination: destination)
        fit([start.coordinate, destination.coordinate])
        work = Task { await run(from: start.coordinate) }
    }

    private func run(from start: Coordinate) async {
        do {
            if mode == .transit {
                if cachedPlans.isEmpty { cachedPlans = try await directions.transit(from: start, to: destination.coordinate) }
                try Task.checkCancellation()
                plans = Array(cachedPlans.sorted { $0.duration < $1.duration }.prefix(4))
                times[.transit] = plans.first?.duration
                selectedPlanID = plans.first?.id
                phase = .ready
                drawPlan()
            } else {
                let found: [Route]
                if let cached = cachedRoutes[mode] { found = cached } else {
                    found = try await directions.routes(from: start, to: destination.coordinate, mode: mode)
                }
                try Task.checkCancellation()
                cachedRoutes[mode] = found
                let best = Array(found.prefix(3))
                times[mode] = best.first?.travelTime
                comparison = await Self.compare(best)
                try Task.checkCancellation()
                routes = best
                selectedID = best.first?.id
                phase = .ready
                draw(animated: true)
                fit(best.flatMap(\.path.coordinates))
            }
        } catch {
            if !Task.isCancelled { phase = .failed(Web.Failure(error).localizedDescription) }
        }
        guard !Task.isCancelled else { return }
        others = Task { await loadOthers(from: start) }
        // Çok kısa yolda çıkış saati fark etmez; trafik bilinmiyorsa da her saat aynıdır.
        if mode == .driving, directions.knowsTraffic, let fastest = routes.first, fastest.travelTime > 600 {
            await planDepartures(from: start, now: fastest.travelTime)
        }
    }

    /// Öteki yolculuk biçimlerinin süreleri, düğmelerinde görünsün diye sırayla alınır.
    private func loadOthers(from start: Coordinate) async {
        let distance = start.distance(to: destination.coordinate)
        for other in TravelMode.allCases where other != mode && times[other] == nil {
            guard !Task.isCancelled else { return }
            let reach: Double = switch other { case .driving: .infinity; case .transit: 150_000; case .walking: 25_000; case .cycling: 60_000 }
            guard distance < reach, other != .transit || distance > 600 else { continue }
            if other == .transit {
                guard let found = try? await directions.transit(from: start, to: destination.coordinate), !Task.isCancelled else { continue }
                cachedPlans = found
                times[other] = found.map(\.duration).min()
            } else {
                guard let found = try? await directions.routes(from: start, to: destination.coordinate, mode: other), !Task.isCancelled else { continue }
                cachedRoutes[other] = found
                times[other] = found.first?.travelTime
            }
        }
    }

    /// Uzun rotada binlerce nokta karşılaştırılır; arka planda yapılır.
    @concurrent
    private static func compare(_ routes: [Route]) async -> Comparison {
        var comparison = Comparison()
        for route in routes {
            for other in routes where other.id != route.id {
                comparison.parts[.init(route: route.id, other: other.id)] = route.path.parts(apartFrom: other.path)
            }
        }
        return comparison
    }

    private func planDepartures(from start: Coordinate, now: TimeInterval) async {
        isPlanningDepartures = true
        defer { isPlanningDepartures = false }
        let dates = DeparturePlan.dates(from: .now)
        let slots = await withTaskGroup(of: DeparturePlan.Slot?.self) { group in
            for date in dates.dropFirst() {
                group.addTask {
                    let time = try? await self.directions.estimate(from: start, to: self.destination.coordinate, departure: date)
                    return time.map { DeparturePlan.Slot(date: date, travelTime: $0.travelTime) }
                }
            }
            var slots = [DeparturePlan.Slot(date: dates[0], travelTime: now)]
            for await slot in group { if let slot { slots.append(slot) } }
            return slots
        }
        // Yarısından azı geldiyse grafik yanıltır.
        guard !Task.isCancelled, slots.count > dates.count / 2 else { return }
        departures = DeparturePlan(slots: slots)
    }

    // MARK: Harita

    func redraw() {
        guard phase == .ready else { return }
        if mode == .transit { return drawPlan() }
        map.showEndpoints(origin: origin?.coordinate, destination: destination)
        draw(animated: false)
        fit(routes.flatMap(\.path.coordinates))
    }

    private func drawPlan() {
        guard let plan = selectedPlan else { return }
        map.show(transit: plan)
        map.showEndpoints(origin: origin?.coordinate, destination: destination, stops: plan.rides.flatMap { [$0.from.coordinate, $0.to.coordinate] })
        fit(plan.legs.flatMap(\.path))
    }

    private func draw(animated: Bool) {
        guard let selectedID else { return }
        let lines = routes.map { route in
            RouteLine(
                route: route, isSelected: route.id == selectedID,
                parts: comparison.parts[.init(route: route.id, other: selectedID)] ?? [],
                label: TripText.current.durationText(route.travelTime)
            )
        }
        map.show(lines, animated: animated)
    }

    private func fit(_ coordinates: [Coordinate]) {
        map.fit(coordinates, padding: UIEdgeInsets(top: 90, left: 48, bottom: 36, right: 48))
    }
}
