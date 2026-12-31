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
    private(set) var freeFlowTime: TimeInterval?
    private(set) var departures: DeparturePlan?
    private(set) var isPlanningDepartures = false

    @ObservationIgnored private let preferences: Preferences
    @ObservationIgnored private let map: MapController
    @ObservationIgnored private let directions: DirectionsService
    @ObservationIgnored private let here: () -> Place?
    @ObservationIgnored private var work: Task<Void, Never>?
    @ObservationIgnored private var comparison = Comparison()

    /// Seçeneklerin birbirinden ayrıldığı yerler: haritada yalnızca bu parçalar ve süre balonları çizilir.
    private nonisolated struct Comparison: Sendable {
        nonisolated struct Pair: Hashable { let route: Route.ID, other: Route.ID }
        var parts: [Pair: [[Coordinate]]] = [:]
        var bubbles: [Route.ID: Coordinate] = [:]
    }

    init(destination: Place, preferences: Preferences, map: MapController, directions: DirectionsService, here: @escaping () -> Place?) {
        self.destination = destination
        self.preferences = preferences
        self.map = map
        self.directions = directions
        self.here = here
        // Yakın yere arabayla gitmek önerilmez.
        let distance = here().map { $0.coordinate.distance(to: destination.coordinate) } ?? .infinity
        mode = distance < 900 ? .walking : .driving
    }

    var selected: Route? { routes.first { $0.id == selectedID } }

    var start: Place? { origin ?? here() }

    /// Trafik etkisi yalnızca en hızlı rotada anlamlıdır; uzun seçenekte fark yoldan da gelir.
    func estimate(for route: Route) -> TravelEstimate? {
        guard mode == .driving, route.id == routes.first?.id, let freeFlowTime else { return nil }
        return TravelEstimate(travelTime: route.travelTime, freeFlowTime: freeFlowTime)
    }

    func setOrigin(_ place: Place?) {
        origin = place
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

    func cancel() {
        work?.cancel()
    }

    func load() {
        work?.cancel()
        routes = []
        selectedID = nil
        freeFlowTime = nil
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
        work = Task { await run(from: start) }
    }

    private func run(from start: Place) async {
        do {
            let found = try await directions.routes(from: start, to: destination, mode: mode, preferences: preferences.routing)
            try Task.checkCancellation()
            let best = Array(found.prefix(3))
            comparison = await Self.compare(best)
            try Task.checkCancellation()
            routes = best
            selectedID = routes.first?.id
            phase = .ready
            draw(animated: true)
            fit(routes.flatMap(\.path.coordinates))
        } catch is CancellationError {
            return
        } catch {
            if !Task.isCancelled { phase = .failed(error.localizedDescription) }
            return
        }
        guard mode == .driving, let fastest = routes.first else { return }
        freeFlowTime = try? await directions.travelTime(
            from: start, to: destination, mode: mode, preferences: preferences.routing,
            departure: TravelEstimate.freeFlowDate(after: .now)
        )
        // Çok kısa yolda çıkış saati fark etmez.
        guard !Task.isCancelled, fastest.travelTime > 600 else { return }
        await planDepartures(from: start, now: fastest.travelTime)
    }

    /// Uzun rotada binlerce nokta karşılaştırılır; arka planda yapılır.
    @concurrent
    private static func compare(_ routes: [Route]) async -> Comparison {
        var comparison = Comparison()
        for route in routes {
            let others = routes.filter { $0.id != route.id }
            comparison.bubbles[route.id] = route.path.distinctPoint(from: others.map(\.path))
            for other in others {
                comparison.parts[.init(route: route.id, other: other.id)] = route.path.parts(apartFrom: other.path)
            }
        }
        return comparison
    }

    private func planDepartures(from start: Place, now: TimeInterval) async {
        isPlanningDepartures = true
        defer { isPlanningDepartures = false }
        let dates = DeparturePlan.dates(from: .now)
        let slots = await withTaskGroup(of: DeparturePlan.Slot?.self) { group in
            for date in dates.dropFirst() {
                group.addTask {
                    let time = try? await self.directions.travelTime(
                        from: start, to: self.destination, mode: self.mode, preferences: self.preferences.routing, departure: date
                    )
                    return time.map { DeparturePlan.Slot(date: date, travelTime: $0) }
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
        map.showEndpoints(origin: origin?.coordinate, destination: destination)
        draw(animated: false)
        fit(routes.flatMap(\.path.coordinates))
    }

    private func draw(animated: Bool) {
        guard let selectedID else { return }
        let lines = routes.map { route in
            RouteLine(
                route, isSelected: route.id == selectedID,
                parts: comparison.parts[.init(route: route.id, other: selectedID)] ?? [],
                bubble: .init(
                    text: TripText.current.durationText(route.travelTime),
                    point: comparison.bubbles[route.id] ?? route.path.coordinate(at: route.path.length / 2)
                )
            )
        }
        map.show(lines, animated: animated)
    }

    private func fit(_ coordinates: [Coordinate]) {
        map.fit(coordinates, padding: UIEdgeInsets(top: 90, left: 48, bottom: 36, right: 48))
    }
}
