import EnlemCore
import MapKit
import QuartzCore

enum DirectionsError: LocalizedError {
    case noRoute, offline, busy

    init(_ error: any Error) {
        if let error = error as? DirectionsError {
            self = error
        } else if let error = error as? MKError {
            self = switch error.code {
            case .loadingThrottled: .busy
            case .serverFailure: .offline
            default: .noRoute
            }
        } else {
            self = (error as NSError).domain == NSURLErrorDomain ? .offline : .noRoute
        }
    }

    var errorDescription: String? {
        switch self {
        case .noRoute: String(localized: "No route found between these points.")
        case .offline: String(localized: "Can't reach the directions service. Check your connection and try again.")
        case .busy: String(localized: "Too many requests. Try again in a minute.")
        }
    }
}

struct RoutePreferences: Hashable {
    var avoidsTolls = false
    var avoidsHighways = false
}

/// Apple'ın yol tarifi servisi. Süreler o anki trafiği içerir.
final class DirectionsService {
    private var budget = RequestBudget()

    func routes(
        from origin: Place, to destination: Place, mode: TravelMode, preferences: RoutePreferences, alternatives: Bool = true
    ) async throws -> [Route] {
        let request = makeRequest(from: origin, to: destination, mode: mode, preferences: preferences)
        request.requestsAlternateRoutes = alternatives
        try await waitForTurn()
        do {
            let response = try await MKDirections(request: request).calculate()
            let routes = await Self.build(response.routes.map(RawRoute.init), mode: mode)
            guard !routes.isEmpty else { throw DirectionsError.noRoute }
            return routes
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            throw DirectionsError(error)
        }
    }

    /// Verilen anda yola çıkılsaydı yolculuk ne kadar sürerdi? `nil` şimdi demektir.
    func travelTime(
        from origin: Place, to destination: Place, mode: TravelMode, preferences: RoutePreferences, departure: Date? = nil
    ) async throws -> TimeInterval {
        let request = makeRequest(from: origin, to: destination, mode: mode, preferences: preferences)
        request.departureDate = departure
        try await waitForTurn()
        do {
            return try await MKDirections(request: request).calculateETA().expectedTravelTime
        } catch {
            throw DirectionsError(error)
        }
    }

    /// Uzun rotada on binlerce nokta vardır. Uzunluklar ve kavşak açıları arka planda hesaplanır;
    /// navigasyon sürerken gelen yeni rota haritayı takmaz.
    @concurrent
    private static func build(_ raw: [RawRoute], mode: TravelMode) async -> [Route] {
        raw.map { Route($0, mode: mode) }
            .filter { $0.path.length > 0 }
            .sorted { $0.travelTime < $1.travelTime }
    }

    private func waitForTurn() async throws {
        let delay = budget.reserve(at: CACurrentMediaTime())
        if delay > 0 { try await Task.sleep(for: .seconds(delay)) }
        try Task.checkCancellation()
    }

    private func makeRequest(
        from origin: Place, to destination: Place, mode: TravelMode, preferences: RoutePreferences
    ) -> MKDirections.Request {
        let request = MKDirections.Request()
        request.source = MKMapItem(origin)
        request.destination = MKMapItem(destination)
        request.transportType = switch mode {
        case .driving: .automobile
        case .walking: .walking
        case .cycling: .cycling
        }
        request.tollPreference = preferences.avoidsTolls ? .avoid : .any
        request.highwayPreference = preferences.avoidsHighways ? .avoid : .any
        return request
    }
}

extension MKMapItem {
    convenience init(_ place: Place) {
        self.init(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(place.coordinate)))
        name = place.name
    }
}

/// MapKit'in döndürdüğü rota, iş parçacıkları arasında taşınabilir biçimde.
private nonisolated struct RawRoute: Sendable {
    let name: String
    let travelTime: TimeInterval
    let distance: Double
    let hasTolls: Bool
    let notices: [String]
    let points: [Coordinate]
    let steps: [RawStep]

    @MainActor
    init(_ route: MKRoute) {
        name = route.name
        travelTime = route.expectedTravelTime
        distance = route.distance
        hasTolls = route.hasTolls
        notices = route.advisoryNotices
        points = route.polyline.points(in: NSRange(location: 0, length: route.polyline.pointCount))
        steps = route.steps.compactMap { step in
            let line = step.polyline
            guard let end = line.points(in: NSRange(location: max(0, line.pointCount - 1), length: min(1, line.pointCount))).first
            else { return nil }
            return RawStep(instruction: step.instructions, notice: step.notice, length: step.distance, end: end)
        }
    }
}

extension MKPolyline {
    fileprivate func points(in range: NSRange) -> [Coordinate] {
        var buffer = [CLLocationCoordinate2D](repeating: CLLocationCoordinate2D(), count: range.length)
        getCoordinates(&buffer, range: range)
        return buffer.map { Coordinate($0) }
    }
}

nonisolated extension Route {
    fileprivate init(_ raw: RawRoute, mode: TravelMode) {
        let path = RoutePath(raw.points)
        self.init(
            name: raw.name, mode: mode, travelTime: raw.travelTime, distance: raw.distance,
            hasTolls: raw.hasTolls, notices: raw.notices, path: path,
            steps: RouteStep.steps(from: raw.steps, along: path)
        )
    }
}
