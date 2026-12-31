import Foundation

/// Harita üzerindeki bir nokta (derece). CoreLocation'a bağlı kalmamak için kendi türümüz.
public struct Coordinate: Hashable, Codable, Sendable {
    public var latitude: Double
    public var longitude: Double

    public init(latitude: Double, longitude: Double) {
        self.latitude = latitude
        self.longitude = longitude
    }

    static let earthRadius = 6_371_008.8

    /// Kuş uçuşu uzaklık (metre).
    public func distance(to other: Coordinate) -> Double {
        let lat1 = latitude * .pi / 180, lat2 = other.latitude * .pi / 180
        let dLat = lat2 - lat1
        let dLon = (other.longitude - longitude) * .pi / 180
        let h = sin(dLat / 2) * sin(dLat / 2) + cos(lat1) * cos(lat2) * sin(dLon / 2) * sin(dLon / 2)
        return 2 * Self.earthRadius * asin(min(1, h.squareRoot()))
    }

    /// Diğer noktaya pusula yönü: kuzey 0, saat yönünde 360'a kadar.
    public func bearing(to other: Coordinate) -> Double {
        let lat1 = latitude * .pi / 180, lat2 = other.latitude * .pi / 180
        let dLon = (other.longitude - longitude) * .pi / 180
        let y = sin(dLon) * cos(lat2)
        let x = cos(lat1) * sin(lat2) - sin(lat1) * cos(lat2) * cos(dLon)
        return Heading.normalized(atan2(y, x) * 180 / .pi)
    }

    /// Verilen yönde `meters` metre ötedeki nokta.
    public func offset(meters: Double, bearing: Double) -> Coordinate {
        let angular = meters / Self.earthRadius
        let theta = bearing * .pi / 180
        let lat1 = latitude * .pi / 180, lon1 = longitude * .pi / 180
        let lat2 = asin(sin(lat1) * cos(angular) + cos(lat1) * sin(angular) * cos(theta))
        let lon2 = lon1 + atan2(sin(theta) * sin(angular) * cos(lat1), cos(angular) - sin(lat1) * sin(lat2))
        return Coordinate(latitude: lat2 * 180 / .pi, longitude: lon2 * 180 / .pi)
    }

    /// Yakın iki nokta arasında doğrusal ara değer.
    func interpolated(to other: Coordinate, fraction: Double) -> Coordinate {
        Coordinate(
            latitude: latitude + (other.latitude - latitude) * fraction,
            longitude: longitude + (other.longitude - longitude) * fraction
        )
    }
}

/// Pusula açılarıyla hesap. Açılar 360'ta başa döndüğü için düz çıkarma yanlış sonuç verir.
public enum Heading {
    /// 0 ≤ açı < 360
    public static func normalized(_ degrees: Double) -> Double {
        let r = degrees.truncatingRemainder(dividingBy: 360)
        return r < 0 ? r + 360 : r
    }

    /// Bir yönden diğerine en kısa dönüş: sağa artı, sola eksi (−180 < sonuç ≤ 180).
    public static func delta(from: Double, to: Double) -> Double {
        let d = normalized(to - from)
        return d > 180 ? d - 360 : d
    }
}
