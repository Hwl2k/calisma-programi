import Foundation
@testable import EnlemCore

/// Elle kurulmuş rota: 1000 m kuzey, sağa dönüp 800 m doğu, sola dönüp 600 m kuzey, varış.
enum Fixtures {
    static let start = Coordinate(latitude: 41.0, longitude: 29.0)

    static func line(from: Coordinate, bearing: Double, length: Double, step: Double = 25) -> [Coordinate] {
        stride(from: 0, through: length, by: step).map { from.offset(meters: $0, bearing: bearing) }
    }

    static func cityRoute(mode: TravelMode = .driving, travelTime: TimeInterval = 240) -> Route {
        let a = line(from: start, bearing: 0, length: 1000)
        let b = line(from: a.last!, bearing: 90, length: 800)
        let c = line(from: b.last!, bearing: 0, length: 600)
        let path = RoutePath(a + b + c)
        return Route(
            name: "Deneme Caddesi", mode: mode, travelTime: travelTime, distance: path.length, path: path,
            steps: [
                RouteStep(instruction: "Kuzeye ilerleyin", offset: 0, maneuver: Maneuver(kind: .depart)),
                RouteStep(instruction: "Sağa dönün", offset: 1000, maneuver: Maneuver(angle: 90)),
                RouteStep(instruction: "Sola dönün", offset: 1800, maneuver: Maneuver(angle: -90)),
                RouteStep(instruction: "Varış noktanıza ulaştınız", offset: path.length, maneuver: Maneuver(kind: .arrive))
            ]
        )
    }

    static func sample(_ c: Coordinate, speed: Double = 12, course: Double? = nil, time: TimeInterval, accuracy: Double = 5) -> LocationSample {
        LocationSample(coordinate: c, accuracy: accuracy, speed: speed, course: course, time: time)
    }
}
