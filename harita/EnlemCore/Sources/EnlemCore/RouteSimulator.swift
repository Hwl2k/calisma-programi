import Foundation

/// Rotayı gitmeden izlemek için sanal sürücü: dönüşlerde yavaşlar, düzlükte hızlanır.
/// Navigasyon önizlemesinde ve testlerde kullanılır.
public struct RouteSimulator: Sendable {
    public let route: Route
    public private(set) var traveled: Double
    public private(set) var speed: Double = 0
    private var time: TimeInterval
    private let cruise: Double

    /// - Parameter cruise: düz yoldaki hız (m/sn); verilmezse rotanın ortalamasından hesaplanır.
    public init(route: Route, startingAt offset: Double = 0, cruise: Double? = nil, time: TimeInterval = 0) {
        self.route = route
        self.time = time
        traveled = offset
        let average = route.path.length / max(route.travelTime, 1)
        self.cruise = cruise ?? (route.mode == .driving ? min(33, max(11, average * 1.6)) : max(1.4, average))
    }

    public var isFinished: Bool { traveled >= route.path.length }

    public mutating func advance(by dt: TimeInterval) -> LocationSample {
        var target = cruise
        if route.mode == .driving {
            for step in route.steps {
                let distance = step.offset - traveled
                guard distance > -10 else { continue }
                guard distance < 160 else { break }
                let turn = step.maneuver.kind == .arrive ? 90 : abs(step.maneuver.angle)
                let corner = max(4, cruise * (1 - min(turn, 120) / 150))
                target = min(target, corner + (cruise - corner) * max(0, distance) / 160)
            }
        }
        let change = max(-4 * dt, min(2.6 * dt, target - speed))
        speed = max(0.8, speed + change)
        traveled = min(route.path.length, traveled + speed * dt)
        time += dt
        return LocationSample(
            coordinate: route.path.coordinate(at: traveled),
            accuracy: 5,
            speed: speed,
            course: route.path.bearing(at: traveled),
            time: time
        )
    }
}
