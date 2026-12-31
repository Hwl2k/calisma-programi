import Foundation

/// GPS saniyede bir ölçüm verir, ekran saniyede 60–120 kare çizer. Bu tür aradaki boşluğu
/// hızla doldurur: imleç rota üzerinde geri gitmeden, sıçramadan akar.
public struct ProgressInterpolator: Sendable {
    /// Gösterilen konum: rota başından uzaklık (metre)
    public private(set) var value: Double
    public private(set) var velocity: Double = 0

    private var fix: (value: Double, speed: Double, time: TimeInterval)?
    private var lastFrame: TimeInterval?

    public init(value: Double = 0) {
        self.value = value
    }

    public mutating func ingest(_ measured: Double, speed: Double, at time: TimeInterval) {
        fix = (measured, max(0, speed), time)
        if lastFrame == nil {
            value = measured
            velocity = max(0, speed)
        }
    }

    /// Ekran karesinde gösterilecek konum.
    public mutating func advance(to time: TimeInterval) -> Double {
        guard let fix else { return value }
        // Uygulama arka plandan dönünce arada geçen süreyi tek karede kapatma.
        let dt = min(max(0, time - (lastFrame ?? time)), 0.25)
        lastFrame = time
        // Ölçüm gecikirse en fazla 2 saniye ileri tahmin et; tünelde sonsuza dek sürüklenmesin.
        let age = max(0, time - fix.time)
        let targetSpeed = age < 2 ? fix.speed : 0
        let target = fix.value + fix.speed * min(age, 2)
        let error = target - value
        if abs(error) > 120 {
            value = target
            velocity = fix.speed
            return value
        }
        let wanted = max(0, targetSpeed + error * 1.4)
        velocity += (wanted - velocity) * (1 - exp(-dt / 0.28))
        value += velocity * dt
        return value
    }
}

/// Açıyı kısa yoldan, yumuşayarak hedefe götürür (359° → 1° geçişinde geri dönmez).
public struct HeadingSmoother: Sendable {
    public private(set) var value: Double
    private let response: TimeInterval

    public init(value: Double = 0, response: TimeInterval = 0.45) {
        self.value = value
        self.response = response
    }

    public mutating func advance(toward target: Double, dt: TimeInterval) -> Double {
        value = Heading.normalized(value + Heading.delta(from: value, to: target) * (1 - exp(-max(0, dt) / response)))
        return value
    }
}

/// Tek bir sayıyı yumuşayarak hedefe götürür (kamera yüksekliği gibi).
public struct ValueSmoother: Sendable {
    public private(set) var value: Double
    private let response: TimeInterval

    public init(value: Double, response: TimeInterval) {
        self.value = value
        self.response = response
    }

    public mutating func advance(toward target: Double, dt: TimeInterval) -> Double {
        value += (target - value) * (1 - exp(-max(0, dt) / response))
        return value
    }
}

/// Navigasyon kamerasının uzaklığı: hızlanınca açılır, dönüşe yaklaşınca kavşağı gösterecek kadar iner.
public enum FollowCamera {
    public static func distance(speed: Double, toManeuver: Double, mode: TravelMode) -> Double {
        guard mode == .driving else { return 420 }
        let cruise = min(1500, 480 + max(0, speed) * 30)
        guard toManeuver < 320 else { return cruise }
        let near = 430.0
        let blend = max(0, min(1, (toManeuver - 60) / 260))
        return near + (max(near, cruise) - near) * blend
    }
}

/// Kameranın duruşu. İki duruş arasında geçiş, haritada uçuyormuş gibi görünür.
public struct CameraPose: Hashable, Sendable {
    public var center: Coordinate
    public var distance: Double
    public var pitch: Double
    public var heading: Double

    public init(center: Coordinate, distance: Double, pitch: Double, heading: Double) {
        self.center = center
        self.distance = distance
        self.pitch = pitch
        self.heading = heading
    }

    /// `t` 0 iken bu duruş, 1 iken `other`. Uzaklık oransal değişir ki yakınlaşma hızı sabit görünsün.
    public func mixed(with other: CameraPose, _ t: Double) -> CameraPose {
        let t = min(1, max(0, t))
        return CameraPose(
            center: center.interpolated(to: other.center, fraction: t),
            distance: max(distance, 1) * pow(max(other.distance, 1) / max(distance, 1), t),
            pitch: pitch + (other.pitch - pitch) * t,
            heading: Heading.normalized(heading + Heading.delta(from: heading, to: other.heading) * t)
        )
    }
}

/// Rota dışındayken imleci ölçümler arasında yumuşatır.
public struct CoordinateSmoother: Sendable {
    public private(set) var value: Coordinate

    public init(value: Coordinate) {
        self.value = value
    }

    public mutating func advance(toward target: Coordinate, dt: TimeInterval) -> Coordinate {
        value = value.distance(to: target) > 150 ? target : value.interpolated(to: target, fraction: 1 - exp(-max(0, dt) / 0.4))
        return value
    }
}
