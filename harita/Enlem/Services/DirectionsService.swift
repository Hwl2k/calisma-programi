import EnlemCore
import Foundation
import QuartzCore

struct RoutePreferences: Hashable {
    var avoidsTolls = false
    var avoidsHighways = false
}

/// Yol tarifi. TomTom anahtarı varsa araba yolları canlı trafikli gelir; yoksa OpenStreetMap yolları kullanılır.
final class DirectionsService {
    private var budget = RequestBudget()
    private let preferences: Preferences
    private let language = TripText.current.language

    init(preferences: Preferences) {
        self.preferences = preferences
    }

    var knowsTraffic: Bool { preferences.trafficKey != nil }

    func routes(from origin: Coordinate, to destination: Coordinate, mode: TravelMode, alternatives: Bool = true) async throws -> [Route] {
        try await waitForTurn()
        if mode == .driving, let key = preferences.trafficKey {
            do {
                return try await live(from: origin, to: destination, key: key, alternatives: alternatives)
            } catch is CancellationError {
                throw CancellationError()
            } catch {
                // Anahtar tükenmiş ya da yanlış olabilir; yol tarifi yine de kesilmez.
                try Task.checkCancellation()
            }
        }
        return try await open(from: origin, to: destination, mode: mode, alternatives: alternatives)
    }

    private func live(from origin: Coordinate, to destination: Coordinate, key: String, alternatives: Bool) async throws -> [Route] {
        let routing = preferences.routing, language = language
        let url = TrafficRoutes.url(
            from: origin, to: destination, mode: .driving, key: key, alternatives: alternatives, language: language,
            avoidsTolls: routing.avoidsTolls, avoidsHighways: routing.avoidsHighways
        )
        return try await Web.load(url) { try TrafficRoutes.routes(from: $0, mode: .driving, language: language) }
            .sorted { $0.travelTime < $1.travelTime }
    }

    private func open(from origin: Coordinate, to destination: Coordinate, mode: TravelMode, alternatives: Bool) async throws -> [Route] {
        let routing = preferences.routing, language = language
        var avoiding: [String] = []
        if mode == .driving, routing.avoidsTolls { avoiding.append("toll") }
        if mode == .driving, routing.avoidsHighways { avoiding.append("motorway") }
        func load(_ avoiding: [String]) async throws -> [Route] {
            let url = OpenRoutes.url(from: origin, to: destination, mode: mode, alternatives: alternatives, avoiding: avoiding)
            return try await Web.load(url) { try OpenRoutes.routes(from: $0, mode: mode, language: language) }
                .sorted { $0.travelTime < $1.travelTime }
        }
        do {
            return try await load(avoiding)
        } catch Web.Failure.noRoute where !avoiding.isEmpty {
            // Kaçınılacak yol olmadan gidilemiyorsa bütün yollar açılır.
            return try await load([])
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            try Task.checkCancellation()
            throw Web.Failure(error)
        }
    }

    /// Yolculuk ne kadar sürer? Trafik biliniyorsa boş yoldaki süresiyle birlikte.
    func estimate(from origin: Coordinate, to destination: Coordinate, departure: Date? = nil) async throws -> TravelEstimate {
        try await waitForTurn()
        if let key = preferences.trafficKey {
            let routing = preferences.routing
            let url = TrafficRoutes.url(
                from: origin, to: destination, mode: .driving, key: key, alternatives: false, language: language,
                avoidsTolls: routing.avoidsTolls, avoidsHighways: routing.avoidsHighways, departure: departure, summaryOnly: true
            )
            if let estimate = try? await Web.load(url, { try TrafficRoutes.estimate(from: $0) }) { return estimate }
            try Task.checkCancellation()
        }
        guard departure == nil else { throw Web.Failure.offline }
        let route = try await open(from: origin, to: destination, mode: .driving, alternatives: false)[0]
        return TravelEstimate(travelTime: route.travelTime)
    }

    func transit(from origin: Coordinate, to destination: Coordinate) async throws -> [TransitPlan] {
        do {
            return try await Web.load(OpenTransit.url(from: origin, to: destination, departure: .now)) { try OpenTransit.plans(from: $0) }
        } catch {
            try Task.checkCancellation()
            let failure = Web.Failure(error)
            if case .noRoute = failure { throw Web.Failure.noTransit }
            throw failure
        }
    }

    /// Anahtarı küçük bir istekle dener.
    static func check(key: String) async throws {
        let a = MapController.fallback
        let url = TrafficRoutes.url(
            from: a, to: a.offset(meters: 2000, bearing: 0), mode: .driving, key: key, alternatives: false, language: .english,
            avoidsTolls: false, avoidsHighways: false, summaryOnly: true
        )
        _ = try await Web.load(url) { try TrafficRoutes.estimate(from: $0) }
    }

    private func waitForTurn() async throws {
        let delay = budget.reserve(at: CACurrentMediaTime())
        if delay > 0 { try await Task.sleep(for: .seconds(delay)) }
        try Task.checkCancellation()
    }
}
