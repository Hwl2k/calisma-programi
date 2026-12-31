import EnlemCore
import Foundation
import Observation

/// Ev ve İş kartlarındaki canlı süreler.
@Observable
final class Commute {
    enum Status: Hashable {
        case estimate(TravelEstimate)
        /// Zaten oradayız
        case here
    }

    private(set) var status: [PlaceLibrary.Shortcut: Status] = [:]

    @ObservationIgnored private let directions: DirectionsService
    @ObservationIgnored private var keys: [PlaceLibrary.Shortcut: Key] = [:]
    @ObservationIgnored private var tasks: [PlaceLibrary.Shortcut: Task<Void, Never>] = [:]
    @ObservationIgnored private var freeFlow: [Key: TimeInterval] = [:]

    /// Aynı yer, aynı bölge ve aynı üç dakika içinde ikinci kez sorulmaz.
    private struct Key: Hashable {
        var place: Place.ID
        var latitude: Int, longitude: Int
        var routing: RoutePreferences
        var slot: Int
    }

    init(directions: DirectionsService) {
        self.directions = directions
    }

    func refresh(_ library: PlaceLibrary, from origin: Coordinate?, routing: RoutePreferences) {
        for shortcut in PlaceLibrary.Shortcut.allCases {
            guard let place = library[shortcut], let origin else {
                keys[shortcut] = nil
                if status[shortcut] != nil { status[shortcut] = nil }
                continue
            }
            if origin.distance(to: place.coordinate) < 200 {
                keys[shortcut] = nil
                if status[shortcut] != .here { status[shortcut] = .here }
                continue
            }
            let key = Key(
                place: place.id, latitude: Int(origin.latitude * 200), longitude: Int(origin.longitude * 200),
                routing: routing, slot: Int(Date.now.timeIntervalSinceReferenceDate / 180)
            )
            guard keys[shortcut] != key else { continue }
            if keys[shortcut]?.place != key.place { status[shortcut] = nil }
            keys[shortcut] = key
            tasks[shortcut]?.cancel()
            tasks[shortcut] = Task { await load(shortcut, place: place, origin: origin, key: key) }
        }
    }

    private func load(_ shortcut: PlaceLibrary.Shortcut, place: Place, origin: Coordinate, key: Key) async {
        let start = Place(name: "", address: "", coordinate: origin)
        guard let now = try? await directions.travelTime(from: start, to: place, mode: .driving, preferences: key.routing) else {
            // Bir sonraki turda yeniden denenir.
            if keys[shortcut] == key { keys[shortcut] = nil }
            return
        }
        guard !Task.isCancelled else { return }
        var dayKey = key
        dayKey.slot = 0
        status[shortcut] = .estimate(TravelEstimate(travelTime: now, freeFlowTime: freeFlow[dayKey]))
        if freeFlow[dayKey] == nil {
            let night = try? await directions.travelTime(
                from: start, to: place, mode: .driving, preferences: key.routing, departure: TravelEstimate.freeFlowDate(after: .now)
            )
            guard let night, !Task.isCancelled else { return }
            freeFlow[dayKey] = night
            status[shortcut] = .estimate(TravelEstimate(travelTime: now, freeFlowTime: night))
        }
    }
}
