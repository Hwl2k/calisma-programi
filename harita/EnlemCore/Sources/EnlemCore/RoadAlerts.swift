import Foundation

/// Yolda dikkat edilecek bir şey: servisten gelen kaza ya da kullanıcının kendi işareti.
public struct RoadAlert: Codable, Hashable, Sendable, Identifiable {
    public enum Kind: String, Codable, Sendable, CaseIterable {
        case crash, police, camera, works, closed, jam, hazard

        /// Kullanıcının bildirebildikleri
        public static let reportable: [Kind] = [.crash, .police, .camera, .works, .closed, .jam]

        /// Kullanıcı işaretinin ömrü; radar yeri kalıcıdır.
        var lifetime: TimeInterval {
            switch self {
            case .crash, .hazard: 3 * 3600
            case .police: 2 * 3600
            case .jam: 3600
            case .closed: 24 * 3600
            case .works: 7 * 24 * 3600
            case .camera: .infinity
            }
        }

        /// Çevresinden dolaşmanın anlamlı olduğu engeller
        public var canBeAvoided: Bool {
            switch self {
            case .crash, .works, .closed, .jam, .hazard: true
            case .police, .camera: false
            }
        }
    }

    public var id: String
    public var kind: Kind
    public var coordinate: Coordinate
    /// Eklediği süre (saniye)
    public var delay: TimeInterval?
    public var detail: String?
    public var isMine: Bool
    public var date: Date

    public init(id: String = UUID().uuidString, kind: Kind, coordinate: Coordinate, delay: TimeInterval? = nil, detail: String? = nil, isMine: Bool = false, date: Date = .now) {
        self.id = id
        self.kind = kind
        self.coordinate = coordinate
        self.delay = delay
        self.detail = detail
        self.isMine = isMine
        self.date = date
    }
}

/// Kullanıcının kendi işaretleri; yalnızca telefonda durur.
public struct ReportLog: Codable, Hashable, Sendable {
    private var reports: [RoadAlert] = []

    public init() {}

    public func current(at now: Date = .now) -> [RoadAlert] {
        reports.filter { now.timeIntervalSince($0.date) < $0.kind.lifetime }
    }

    public mutating func add(_ kind: RoadAlert.Kind, at coordinate: Coordinate, date: Date = .now) {
        reports = current(at: date).filter { $0.kind != kind || $0.coordinate.distance(to: coordinate) > 60 }
        reports.append(RoadAlert(kind: kind, coordinate: coordinate, isMine: true, date: date))
    }

    public mutating func remove(_ id: RoadAlert.ID) {
        reports.removeAll { $0.id == id }
    }
}

/// Rota üzerindeki uyarılar: her birini yaklaşınca bir kez haber verir.
public struct AlertWatcher: Sendable {
    public struct Ahead: Hashable, Sendable {
        public var alert: RoadAlert
        public var distance: Double

        public init(alert: RoadAlert, distance: Double) {
            self.alert = alert
            self.distance = distance
        }
    }

    private var path: RoutePath
    private var items: [(offset: Double, alert: RoadAlert)] = []
    private var told: Set<RoadAlert.ID> = []

    public init(path: RoutePath) {
        self.path = path
    }

    /// Yalnızca rotanın üstündekiler, sırayla
    public var alerts: [RoadAlert] { items.map(\.alert) }

    public mutating func set(path: RoutePath) {
        self.path = path
        set(items.map(\.alert))
    }

    /// Rotaya 35 metreden uzak olanlar başka yoldadır.
    public mutating func set(_ alerts: [RoadAlert]) {
        items = alerts.compactMap { alert in
            guard let match = path.project(alert.coordinate), match.lateral < 35 else { return nil }
            return (match.offset, alert)
        }
        .sorted { $0.offset < $1.offset }
    }

    /// Yeni işaretlenen yer hemen geri uyarılmasın.
    public mutating func mute(_ id: RoadAlert.ID) { told.insert(id) }

    public mutating func advance(to traveled: Double, speed: Double) -> Ahead? {
        let reach = min(1500, max(300, speed * 32))
        for item in items where item.offset > traveled + 20 && item.offset - traveled < reach && !told.contains(item.alert.id) {
            told.insert(item.alert.id)
            return Ahead(alert: item.alert, distance: item.offset - traveled)
        }
        return nil
    }
}

/// TomTom'un canlı olay servisi: kaza, yol çalışması, kapalı yol.
public enum TrafficIncidents {
    public static func url(south: Double, west: Double, north: Double, east: Double, key: String, language: TripText.Language) -> URL {
        var link = URLComponents(string: "https://api.tomtom.com/traffic/services/5/incidentDetails")!
        link.queryItems = [
            URLQueryItem(name: "key", value: key),
            URLQueryItem(name: "bbox", value: [west, south, east, north].map { String(format: "%.5f", $0) }.joined(separator: ",")),
            URLQueryItem(name: "fields", value: "{incidents{geometry{type,coordinates},properties{id,iconCategory,delay,from,to,events{description}}}}"),
            URLQueryItem(name: "language", value: language == .turkish ? "tr-TR" : "en-US"),
            URLQueryItem(name: "timeValidityFilter", value: "present")
        ]
        return link.url!
    }

    public static func alerts(from data: Data) throws -> [RoadAlert] {
        guard let answer = try? JSONDecoder().decode(Answer.self, from: data) else { throw ServiceError.badAnswer }
        return answer.incidents.compactMap { incident in
            guard let first = incident.geometry.first, let id = incident.properties.id else { return nil }
            let kind: RoadAlert.Kind
            switch incident.properties.iconCategory {
            case 1: kind = .crash
            case 7, 9: kind = .works
            case 8: kind = .closed
            case 6: kind = .jam
            case 3, 5, 11, 14: kind = .hazard
            default: return nil
            }
            // Her küçük yavaşlama uyarı değildir.
            if kind == .jam, (incident.properties.delay ?? 0) < 180 { return nil }
            return RoadAlert(
                id: id, kind: kind, coordinate: first, delay: incident.properties.delay,
                detail: incident.properties.events?.first?.description ?? incident.properties.from
            )
        }
    }

    private struct Answer: Decodable { var incidents: [Incident] }
    private struct Incident: Decodable {
        struct Event: Decodable { var description: String? }
        struct Properties: Decodable {
            var id: String?
            var iconCategory: Int
            var delay: Double?
            var from: String?
            var events: [Event]?
        }
        struct Geometry: Decodable {
            var first: Coordinate?
            enum CodingKeys: String, CodingKey { case coordinates }
            init(from decoder: any Decoder) throws {
                let values = try decoder.container(keyedBy: CodingKeys.self)
                if let line = try? values.decode([[Double]].self, forKey: .coordinates) {
                    first = line.first.flatMap { Coordinate(pair: $0) }
                } else {
                    first = (try? values.decode([Double].self, forKey: .coordinates)).flatMap { Coordinate(pair: $0) }
                }
            }
        }
        var geometry: Geometry
        var properties: Properties
    }
}

/// OpenStreetMap'teki sabit hız kameraları (Overpass).
public enum SpeedCameras {
    public static func url(south: Double, west: Double, north: Double, east: Double) -> URL {
        var link = URLComponents(string: "https://overpass-api.de/api/interpreter")!
        let box = [south, west, north, east].map { String(format: "%.4f", $0) }.joined(separator: ",")
        link.queryItems = [URLQueryItem(name: "data", value: "[out:json][timeout:20];node[\"highway\"=\"speed_camera\"](\(box));out 400;")]
        return link.url!
    }

    public static func alerts(from data: Data) throws -> [RoadAlert] {
        struct Answer: Decodable {
            struct Node: Decodable { var id: Int, lat: Double, lon: Double }
            var elements: [Node]
        }
        guard let answer = try? JSONDecoder().decode(Answer.self, from: data) else { throw ServiceError.badAnswer }
        return answer.elements.map {
            RoadAlert(id: "kamera\($0.id)", kind: .camera, coordinate: Coordinate(latitude: $0.lat, longitude: $0.lon), date: .distantPast)
        }
    }
}
