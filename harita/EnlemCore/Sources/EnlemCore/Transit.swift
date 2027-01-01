import Foundation

/// Toplu taşımayla bir yolculuk: yürüyüşler ve binilen hatlar.
public struct TransitPlan: Hashable, Sendable, Identifiable {
    public enum Vehicle: String, Hashable, Sendable { case walk, bus, tram, metro, rail, ferry, cable, other }

    public struct Stop: Hashable, Sendable {
        public var name: String
        public var coordinate: Coordinate
    }

    public struct Leg: Hashable, Sendable {
        public var vehicle: Vehicle
        /// "M4", "15F"
        public var line: String?
        public var headsign: String?
        /// Hattın kendi rengi, "E0218A"
        public var color: String?
        public var start: Date
        public var end: Date
        public var from: Stop
        public var to: Stop
        /// Binişten sonra geçilen duraklar, ineceğimiz dahil
        public var stops: [Stop]
        public var distance: Double?
        public var path: [Coordinate]
        public var isLive: Bool

        public var duration: TimeInterval { end.timeIntervalSince(start) }
    }

    public var id: String { legs.map { ($0.line ?? "") + "\(Int($0.start.timeIntervalSince1970))" }.joined(separator: "-") }
    public var start: Date
    public var end: Date
    public var legs: [Leg]

    public var duration: TimeInterval { end.timeIntervalSince(start) }
    public var rides: [Leg] { legs.filter { $0.vehicle != .walk } }
}

/// Açık toplu taşıma servisi (Transitous, MOTIS).
public enum OpenTransit {
    public static func url(from a: Coordinate, to b: Coordinate, departure: Date, version: Int = 5) -> URL {
        var link = URLComponents(string: "https://api.transitous.org/api/v\(version)/plan")!
        link.queryItems = [
            URLQueryItem(name: "fromPlace", value: "\(a.latitude),\(a.longitude)"),
            URLQueryItem(name: "toPlace", value: "\(b.latitude),\(b.longitude)"),
            URLQueryItem(name: "time", value: departure.formatted(.iso8601)),
            URLQueryItem(name: "numItineraries", value: "4"),
            URLQueryItem(name: "language", value: "tr")
        ]
        return link.url!
    }

    public static func plans(from data: Data) throws -> [TransitPlan] {
        guard let answer = try? JSONDecoder().decode(Answer.self, from: data) else { throw ServiceError.badAnswer }
        let plans = answer.itineraries.compactMap { raw -> TransitPlan? in
            let legs = raw.legs.compactMap(build).filter { $0.vehicle != .walk || $0.duration >= 30 }
            guard let first = legs.first, let last = legs.last, legs.contains(where: { $0.vehicle != .walk }) else { return nil }
            return TransitPlan(start: first.start, end: last.end, legs: legs)
        }
        guard !plans.isEmpty else { throw ServiceError.noRoute }
        // Aynı hatların art arda seferleri listeyi doldurmasın.
        var seen: Set<[String]> = []
        return plans.sorted { $0.end < $1.end }.filter { seen.insert($0.rides.map { $0.line ?? $0.vehicle.rawValue }).inserted }
    }

    private static func build(_ raw: RawLeg) -> TransitPlan.Leg? {
        guard let start = date(raw.startTime), let end = date(raw.endTime) else { return nil }
        let vehicle: TransitPlan.Vehicle = switch raw.mode {
        case "WALK": .walk
        case "BUS", "COACH": .bus
        case "TRAM": .tram
        case "SUBWAY", "METRO": .metro
        case "RAIL", "HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "REGIONAL_RAIL", "REGIONAL_FAST_RAIL", "SUBURBAN": .rail
        case "FERRY": .ferry
        case "FUNICULAR", "AERIAL_LIFT", "AREAL_LIFT", "CABLE_CAR": .cable
        default: .other
        }
        let from = stop(raw.from), to = stop(raw.to)
        let path = decode(raw.legGeometry.points, precision: raw.legGeometry.precision ?? 6)
        let line = [raw.routeShortName, raw.displayName, raw.routeLongName].compactMap { $0 }.first { !$0.isEmpty }
        return TransitPlan.Leg(
            vehicle: vehicle, line: vehicle == .walk ? nil : line, headsign: raw.headsign,
            color: raw.routeColor.flatMap { $0.count == 6 ? $0 : nil }, start: start, end: end, from: from, to: to,
            stops: vehicle == .walk ? [] : (raw.intermediateStops ?? []).map(stop) + [to], distance: raw.distance,
            path: path.count > 1 ? path : [from.coordinate, to.coordinate], isLive: raw.realTime ?? false
        )
    }

    private static func stop(_ raw: RawStop) -> TransitPlan.Stop {
        TransitPlan.Stop(name: ["START", "END"].contains(raw.name) ? "" : raw.name, coordinate: Coordinate(latitude: raw.lat, longitude: raw.lon))
    }

    private static func date(_ text: String) -> Date? {
        (try? Date(text, strategy: .iso8601)) ?? (try? Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true)))
    }

    /// Google'ın sıkıştırılmış çizgi biçimi
    static func decode(_ text: String, precision: Int) -> [Coordinate] {
        let scale = pow(10, Double(precision)), bytes = Array(text.utf8)
        var result: [Coordinate] = [], index = 0, lat = 0, lon = 0
        func next() -> Int? {
            var value = 0, shift = 0
            while index < bytes.count, shift < 60 {
                let byte = Int(bytes[index]) - 63
                index += 1
                value |= (byte & 0x1F) << shift
                shift += 5
                if byte < 0x20 { return value & 1 == 1 ? ~(value >> 1) : value >> 1 }
            }
            return nil
        }
        while index < bytes.count, let a = next(), let b = next() {
            lat += a
            lon += b
            result.append(Coordinate(latitude: Double(lat) / scale, longitude: Double(lon) / scale))
        }
        return result
    }

    private struct Answer: Decodable { var itineraries: [Itinerary] }
    private struct Itinerary: Decodable { var legs: [RawLeg] }
    private struct RawStop: Decodable { var name: String, lat: Double, lon: Double }
    private struct RawLeg: Decodable {
        struct Line: Decodable { var points: String, precision: Int? }
        var mode, startTime, endTime: String
        var from, to: RawStop
        var routeShortName, routeLongName, displayName, headsign, routeColor: String?
        var distance: Double?
        var realTime: Bool?
        var intermediateStops: [RawStop]?
        var legGeometry: Line
    }
}

/// Yolculuğu konumla izler: hangi bölümdeyiz, ne zaman ineceğiz?
public struct TransitFollower: Sendable {
    public enum Event: Hashable, Sendable {
        /// İnmeye bir durak kaldı
        case alightNext(leg: Int)
        case alightNow(leg: Int)
        case arrived
    }

    public let plan: TransitPlan
    public private(set) var legIndex = 0
    public private(set) var stopsLeft: Int?
    private var told: Set<Event> = []

    public init(plan: TransitPlan) {
        self.plan = plan
        stopsLeft = plan.legs.first.flatMap { $0.stops.isEmpty ? nil : $0.stops.count }
    }

    public mutating func update(_ here: Coordinate) -> [Event] {
        guard plan.legs.indices.contains(legIndex) else { return [] }
        let leg = plan.legs[legIndex]
        var events: [Event] = []
        func tell(_ event: Event) { if told.insert(event).inserted { events.append(event) } }
        if leg.stops.isEmpty {
            guard here.distance(to: leg.to.coordinate) < (legIndex == plan.legs.count - 1 ? 40 : 80) else { return [] }
            advance(&events)
            return events
        }
        // En yakın durak, ancak gerçekten yanındaysak sayılır; hat kıvrılsa da geri gidilmez.
        if let near = leg.stops.indices.filter({ here.distance(to: leg.stops[$0].coordinate) < 250 })
            .min(by: { here.distance(to: leg.stops[$0].coordinate) < here.distance(to: leg.stops[$1].coordinate) }) {
            stopsLeft = min(stopsLeft ?? .max, leg.stops.count - 1 - near)
        }
        if stopsLeft == 1 || (leg.stops.count == 1 && here.distance(to: leg.from.coordinate) > 250 && stopsLeft != 0) { tell(.alightNext(leg: legIndex)) }
        if stopsLeft == 0 {
            tell(.alightNow(leg: legIndex))
            advance(&events)
        }
        return events
    }

    private mutating func advance(_ events: inout [Event]) {
        legIndex += 1
        stopsLeft = plan.legs.indices.contains(legIndex) && !plan.legs[legIndex].stops.isEmpty ? plan.legs[legIndex].stops.count : nil
        if legIndex == plan.legs.count { events.append(.arrived) }
    }
}
