/// Harita üzerindeki bir nokta (derece). CoreLocation'a bağlı kalmamak için kendi türümüz.
public struct Coordinate: Hashable, Codable, Sendable {
    public var latitude: Double
    public var longitude: Double

    public init(latitude: Double, longitude: Double) {
        self.latitude = latitude
        self.longitude = longitude
    }
}
