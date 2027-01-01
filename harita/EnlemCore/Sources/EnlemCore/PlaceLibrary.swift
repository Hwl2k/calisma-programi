import Foundation

/// Haritadaki bir yer.
public struct Place: Codable, Hashable, Sendable, Identifiable {
    /// OpenStreetMap kimliği; yoksa koordinattan türetilir.
    public var id: String
    public var name: String
    public var address: String
    public var coordinate: Coordinate
    public var category: PlaceCategory?
    public var phone: String?
    public var website: URL?

    public init(
        id: String? = nil, name: String, address: String, coordinate: Coordinate,
        category: PlaceCategory? = nil, phone: String? = nil, website: URL? = nil
    ) {
        self.id = id ?? Self.identifier(for: coordinate)
        self.name = name
        self.address = address
        self.coordinate = coordinate
        self.category = category
        self.phone = phone
        self.website = website
    }

    /// Yaklaşık bir metre duyarlıkta koordinat kimliği.
    static func identifier(for c: Coordinate) -> String {
        "@\(Int((c.latitude * 100_000).rounded())),\(Int((c.longitude * 100_000).rounded()))"
    }

    /// Kimlikler farklı olsa da 25 metre içindeki aynı adlı yer aynı yerdir.
    public func isSamePlace(as other: Place) -> Bool {
        id == other.id || (name == other.name && coordinate.distance(to: other.coordinate) < 25)
    }

    /// Diske yazılan hâli. Telefon ve site saklanmaz.
    var stored: Place {
        var copy = self
        copy.phone = nil
        copy.website = nil
        return copy
    }
}

public enum PlaceCategory: String, Codable, Sendable, CaseIterable {
    case fuel, charging, parking, food, coffee, market, pharmacy, hospital, atm, hotel
}

/// Kullanıcının kayıtlı yerleri: Ev, İş, favoriler ve son gidilenler. Yalnızca telefonda durur.
public struct PlaceLibrary: Codable, Hashable, Sendable {
    public private(set) var home: Place?
    public private(set) var work: Place?
    public private(set) var favorites: [Place] = []
    public private(set) var recents: [Place] = []
    /// Arabanın bırakıldığı yer
    public private(set) var parked: Place?

    public static let recentLimit = 20

    public enum Shortcut: String, Codable, Sendable, CaseIterable { case home, work }

    public init() {}

    public subscript(shortcut: Shortcut) -> Place? {
        shortcut == .home ? home : work
    }

    public mutating func set(_ place: Place?, as shortcut: Shortcut) {
        switch shortcut {
        case .home: home = place?.stored
        case .work: work = place?.stored
        }
    }

    public mutating func park(_ place: Place?) { parked = place?.stored }

    public func isFavorite(_ place: Place) -> Bool {
        favorites.contains { $0.isSamePlace(as: place) }
    }

    public mutating func toggleFavorite(_ place: Place) {
        if isFavorite(place) {
            favorites.removeAll { $0.isSamePlace(as: place) }
        } else {
            favorites.insert(place.stored, at: 0)
        }
    }

    /// En son gidilen en üste gelir; tekrarlar tek satırda kalır.
    public mutating func addRecent(_ place: Place) {
        recents.removeAll { $0.isSamePlace(as: place) }
        recents.insert(place.stored, at: 0)
        if recents.count > Self.recentLimit { recents.removeLast(recents.count - Self.recentLimit) }
    }

    public mutating func removeRecent(_ place: Place) {
        recents.removeAll { $0.isSamePlace(as: place) }
    }

    public mutating func clearRecents() {
        recents = []
    }
}
