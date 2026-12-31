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

extension Coordinate {
    /// Trafik soldan mı akıyor? Bölgeler kabacadır; sınır yakınında yanılabilir.
    var drivesOnLeft: Bool {
        Self.leftHandAreas.contains { $0.latitudes.contains(latitude) && $0.longitudes.contains(longitude) }
    }

    private static let leftHandAreas: [(latitudes: ClosedRange<Double>, longitudes: ClosedRange<Double>)] = [
        (34.5...35.75, 32.2...34.65),   // Kıbrıs
        (49.8...61, -11...1.8),         // Birleşik Krallık, İrlanda
        (35.7...36.15, 14.1...14.65),   // Malta
        (30...41.6, 129.6...142.3),     // Japonya
        (41.3...45.6, 139.3...146),     // Hokkaido
        (-44 ... -10, 112...154),       // Avustralya
        (-48 ... -34, 166...180),       // Yeni Zelanda
        (5.5...28.2, 66.5...92.2),      // Hindistan, Sri Lanka, Bangladeş, güney Pakistan
        (28.2...35.5, 72...79.5),       // Kuzey Hindistan, kuzey Pakistan
        (6.5...17.8, 98.2...102.3),     // Tayland
        (-11...6.5, 95...119),          // Malezya, Singapur, Endonezya
        (-35 ... -17.4, 11.7...40.9),   // Güney Afrika ve komşuları
        (-11.7...3.4, 31.3...41)        // Kenya, Tanzanya, Uganda
    ]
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
