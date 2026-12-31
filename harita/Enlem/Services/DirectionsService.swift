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
            let routes = response.routes.map { Route($0, mode: mode) }.filter { $0.path.length > 0 }
            guard !routes.isEmpty else { throw DirectionsError.noRoute }
            return routes.sorted { $0.travelTime < $1.travelTime }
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

extension MKPolyline {
    var pathCoordinates: [Coordinate] {
        var buffer = [CLLocationCoordinate2D](repeating: CLLocationCoordinate2D(), count: pointCount)
        getCoordinates(&buffer, range: NSRange(location: 0, length: pointCount))
        return buffer.map(Coordinate.init)
    }
}

extension Route {
    init(_ route: MKRoute, mode: TravelMode) {
        let path = RoutePath(route.polyline.pathCoordinates)
        let raw = route.steps.map { step in
            RawStep(
                instruction: step.instructions, notice: step.notice, length: step.distance,
                end: step.polyline.pathCoordinates.last ?? path.coordinate(at: 0)
            )
        }
        self.init(
            name: route.name, mode: mode, travelTime: route.expectedTravelTime, distance: route.distance,
            hasTolls: route.hasTolls, notices: route.advisoryNotices, path: path,
            steps: RouteStep.steps(from: raw, along: path)
        )
    }
}
