import Foundation

/// OpenStreetMap yerlerinde arama (Photon).
public enum OpenPlaces {
    public static func search(_ text: String, near center: Coordinate, limit: Int = 12) -> URL {
        link("api/", [("q", text), ("lat", "\(center.latitude)"), ("lon", "\(center.longitude)"), ("limit", "\(limit)")])
    }

    public static func nearby(_ category: PlaceCategory, around center: Coordinate, kilometers: Double = 6) -> URL {
        link("reverse", [
            ("lat", "\(center.latitude)"), ("lon", "\(center.longitude)"), ("radius", "\(kilometers)"), ("limit", "30")
        ] + category.tags.map { ("osm_tag", $0) })
    }

    public static func address(of point: Coordinate) -> URL {
        link("reverse", [("lat", "\(point.latitude)"), ("lon", "\(point.longitude)")])
    }

    private static func link(_ path: String, _ items: [(String, String)]) -> URL {
        var link = URLComponents(string: "https://photon.komoot.io/" + path)!
        link.queryItems = items.map { URLQueryItem(name: $0.0, value: $0.1) }
        return link.url!
    }

    /// `fallback`: adı olmayan kaydın adı ("Otopark")
    public static func places(from data: Data, fallback: String? = nil) throws -> [Place] {
        guard let answer = try? JSONDecoder().decode(Answer.self, from: data) else { throw ServiceError.badAnswer }
        var places: [Place] = []
        for feature in answer.features {
            guard let coordinate = Coordinate(pair: feature.geometry.coordinates) else { continue }
            let p = feature.properties
            let street = p.street.map { [$0, p.housenumber].compactMap { $0 }.joined(separator: " ") }
            var parts: [String] = []
            for part in [street, p.district, p.city ?? p.county, p.state].compactMap({ $0 }) where part != p.name && !parts.contains(part) {
                parts.append(part)
            }
            let name = p.name ?? fallback ?? street ?? parts.first
            guard let name else { continue }
            if p.name == nil, fallback == nil { parts.removeAll { $0 == name } }
            let place = Place(
                id: p.osmID.map { (p.osmType ?? "") + "\($0)" }, name: name, address: parts.joined(separator: ", "),
                coordinate: coordinate, category: PlaceCategory(key: p.key, value: p.value)
            )
            // Uzun bir cadde, her parçası için ayrı sonuç olarak gelir.
            guard !places.contains(where: { $0.name == place.name && ($0.address == place.address || $0.isSamePlace(as: place)) && p.key != "amenity" }) else { continue }
            places.append(place)
        }
        return places
    }

    private struct Answer: Decodable { var features: [Feature] }
    private struct Feature: Decodable {
        struct Point: Decodable { var coordinates: [Double] }
        struct Properties: Decodable {
            var name, street, housenumber, district, city, county, state, key, value, osmType: String?
            var osmID: Int?
            enum CodingKeys: String, CodingKey {
                case name, street, housenumber, district, city, county, state
                case key = "osm_key", value = "osm_value", osmType = "osm_type", osmID = "osm_id"
            }
        }
        var geometry: Point
        var properties: Properties
    }
}

extension PlaceCategory {
    var tags: [String] {
        switch self {
        case .fuel: ["amenity:fuel"]
        case .charging: ["amenity:charging_station"]
        case .parking: ["amenity:parking"]
        case .food: ["amenity:restaurant", "amenity:fast_food"]
        case .coffee: ["amenity:cafe"]
        case .market: ["shop:supermarket", "shop:convenience"]
        case .pharmacy: ["amenity:pharmacy"]
        case .hospital: ["amenity:hospital"]
        case .atm: ["amenity:atm", "amenity:bank"]
        case .hotel: ["tourism:hotel"]
        }
    }

    init?(key: String?, value: String?) {
        guard let key, let value, let match = Self.allCases.first(where: { $0.tags.contains(key + ":" + value) }) else { return nil }
        self = match
    }

    /// Haritadaki simgenin türü (OpenMapTiles `class`/`subclass`)
    public init?(mapClass: String?, subclass: String?) {
        let names = [subclass, mapClass].compactMap { $0 }
        for name in names {
            switch name {
            case "fuel": self = .fuel
            case "charging_station": self = .charging
            case "parking": self = .parking
            case "restaurant", "fast_food": self = .food
            case "cafe", "bakery": self = .coffee
            case "supermarket", "convenience", "grocery", "shop": self = .market
            case "pharmacy": self = .pharmacy
            case "hospital": self = .hospital
            case "atm", "bank": self = .atm
            case "lodging", "hotel": self = .hotel
            default: continue
            }
            return
        }
        return nil
    }
}
