import Foundation

public enum ServiceError: Error, Equatable {
    case noRoute, badAnswer
}

/// Rotanın sıkışık bir bölümü
public struct Congestion: Hashable, Sendable {
    /// Rota başından uzaklıklar (metre)
    public var range: ClosedRange<Double>
    public var level: TrafficLevel

    public init(range: ClosedRange<Double>, level: TrafficLevel) {
        self.range = range
        self.level = level
    }
}

/// OpenStreetMap tabanlı açık rota servisi (OSRM). Trafik bilmez.
public enum OpenRoutes {
    public static func url(from a: Coordinate, to b: Coordinate, mode: TravelMode, alternatives: Bool, avoiding: [String] = []) -> URL {
        let profile = switch mode { case .walking: "foot"; case .cycling: "bike"; default: "car" }
        var link = URLComponents(string: "https://routing.openstreetmap.de/routed-\(profile)/route/v1/driving/\(a.longitude),\(a.latitude);\(b.longitude),\(b.latitude)")!
        link.queryItems = [
            URLQueryItem(name: "overview", value: "full"), URLQueryItem(name: "geometries", value: "geojson"),
            URLQueryItem(name: "steps", value: "true"), URLQueryItem(name: "alternatives", value: alternatives ? "true" : "false")
        ]
        if !avoiding.isEmpty { link.queryItems?.append(URLQueryItem(name: "exclude", value: avoiding.joined(separator: ","))) }
        return link.url!
    }

    public static func routes(from data: Data, mode: TravelMode, language: TripText.Language) throws -> [Route] {
        guard let answer = try? JSONDecoder().decode(Answer.self, from: data) else { throw ServiceError.badAnswer }
        let routes = (answer.routes ?? []).compactMap { build($0, mode: mode, language: language) }
        guard !routes.isEmpty else { throw ServiceError.noRoute }
        return routes
    }

    private static func build(_ raw: RawRoute, mode: TravelMode, language: TripText.Language) -> Route? {
        let path = RoutePath(raw.geometry.coordinates.compactMap { Coordinate(pair: $0) })
        guard path.length > 0 else { return nil }
        let raws = raw.legs.flatMap(\.steps)
        let scale = path.length / max(1, raws.reduce(0) { $0 + $1.distance })
        var steps: [RouteStep] = [], offset = 0.0
        for (index, step) in raws.enumerated() {
            defer { offset += step.distance * scale }
            if step.maneuver.type == "arrive" {
                if index == raws.count - 1 {
                    steps.append(Turn(kind: .arrive, angle: 0).step(at: path.length, language: language))
                }
            } else if let turn = turn(step, next: raws.dropFirst(index + 1).first) {
                steps.append(turn.step(at: offset, language: language))
            }
        }
        return Route(
            name: longestRoad(raws) ?? "", mode: mode, travelTime: raw.duration, distance: raw.distance,
            startRoad: raws.first.flatMap(\.road), path: path, steps: steps
        )
    }

    /// Adı değişen ama düz giden yol söylenmez; sürücüye yalnızca karar verdiği yerler gösterilir.
    private static func turn(_ step: RawStep, next: RawStep?) -> Turn? {
        let maneuver = step.maneuver
        let modifier = maneuver.modifier ?? "straight"
        let side: Double = modifier.hasSuffix("left") ? -1 : modifier.hasSuffix("right") ? 1 : 0
        let typical: Double = modifier.hasPrefix("sharp") ? 135 : modifier.hasPrefix("slight") ? 35 : side == 0 ? 0 : 90
        let measured = Heading.delta(from: maneuver.bearingBefore ?? 0, to: maneuver.bearingAfter ?? 0)
        // Ölçülen açı, servisin söylediği tarafla çelişirse servise uyulur.
        let angle = side != 0 && measured * side < 10 ? typical * side : measured
        var turn = Turn(kind: .turn, angle: angle, road: step.road, toward: step.toward)
        switch maneuver.type {
        case "roundabout", "rotary":
            let out = next?.maneuver.type.hasPrefix("exit") == true ? next : nil
            turn.kind = .roundabout
            turn.road = out?.road ?? step.road
            turn.toward = out?.toward ?? step.toward
            turn.exitNumber = maneuver.exit
            turn.angle = Heading.delta(from: maneuver.bearingBefore ?? 0, to: out?.maneuver.bearingAfter ?? maneuver.bearingAfter ?? 0)
        case "exit roundabout", "exit rotary", "depart", "notification", "new name", "use lane":
            return nil
        case "off ramp":
            turn.kind = .exit
            turn.exitCode = step.exits?.split(separator: ";").first.map(String.init)
            if side == 0 { turn.angle = 35 }
        case "on ramp", "fork":
            guard side != 0 else { return nil }
            turn.kind = abs(angle) > 60 ? .turn : .keep
        case "merge":
            guard side != 0 else { return nil }
            turn.kind = .merge
        default:
            if modifier == "uturn" { turn.kind = .uTurn } else if side == 0 { return nil }
        }
        if step.mode == "ferry" { turn.kind = .ferry }
        return turn
    }

    private static func longestRoad(_ steps: [RawStep]) -> String? {
        var lengths: [String: Double] = [:]
        for step in steps { if let road = step.road { lengths[road, default: 0] += step.distance } }
        return lengths.max { ($0.value, $1.key) < ($1.value, $0.key) }?.key
    }

    private struct Answer: Decodable { var routes: [RawRoute]? }
    private struct RawRoute: Decodable {
        struct Line: Decodable { var coordinates: [[Double]] }
        struct Leg: Decodable { var steps: [RawStep] }
        var geometry: Line
        var legs: [Leg]
        var distance: Double
        var duration: Double
    }
    private struct RawStep: Decodable {
        struct Maneuver: Decodable {
            var type: String
            var modifier: String?
            var exit: Int?
            var bearingBefore: Double?
            var bearingAfter: Double?
            enum CodingKeys: String, CodingKey { case type, modifier, exit, bearingBefore = "bearing_before", bearingAfter = "bearing_after" }
        }
        var maneuver: Maneuver
        var distance: Double
        var name: String?
        var ref: String?
        var destinations: String?
        var exits: String?
        var mode: String?

        var road: String? {
            [name, ref?.split(separator: ";").first.map(String.init)].compactMap { $0 }.first { !$0.isEmpty }
        }

        /// "O-2: Ankara, Kadıköy, Ümraniye" → "Ankara, Kadıköy"
        var toward: String? {
            guard let text = destinations?.split(separator: ":").last else { return nil }
            let names = text.split(separator: ",").prefix(2).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            return names.isEmpty ? nil : names.joined(separator: ", ")
        }
    }
}

/// TomTom: canlı trafikli rota. Kullanıcının kendi ücretsiz anahtarıyla çalışır.
public enum TrafficRoutes {
    public static func url(
        from a: Coordinate, to b: Coordinate, mode: TravelMode, key: String, alternatives: Bool, language: TripText.Language,
        avoidsTolls: Bool, avoidsHighways: Bool, departure: Date? = nil, summaryOnly: Bool = false
    ) -> URL {
        var link = URLComponents(string: "https://api.tomtom.com/routing/1/calculateRoute/\(a.latitude),\(a.longitude):\(b.latitude),\(b.longitude)/json")!
        var items = [
            URLQueryItem(name: "key", value: key), URLQueryItem(name: "traffic", value: "true"),
            URLQueryItem(name: "computeTravelTimeFor", value: "all"),
            URLQueryItem(name: "travelMode", value: mode == .walking ? "pedestrian" : mode == .cycling ? "bicycle" : "car")
        ]
        if avoidsTolls { items.append(URLQueryItem(name: "avoid", value: "tollRoads")) }
        if avoidsHighways { items.append(URLQueryItem(name: "avoid", value: "motorways")) }
        if let departure { items.append(URLQueryItem(name: "departAt", value: departure.formatted(.iso8601))) }
        if summaryOnly {
            items.append(URLQueryItem(name: "routeRepresentation", value: "summaryOnly"))
        } else {
            items += [
                URLQueryItem(name: "instructionsType", value: "text"), URLQueryItem(name: "sectionType", value: "traffic"),
                URLQueryItem(name: "sectionType", value: "tollRoad"), URLQueryItem(name: "maxAlternatives", value: alternatives ? "2" : "0"),
                URLQueryItem(name: "language", value: language == .turkish ? "tr-TR" : "en-US")
            ]
        }
        link.queryItems = items
        return link.url!
    }

    public static func estimate(from data: Data) throws -> TravelEstimate {
        guard let answer = try? JSONDecoder().decode(Answer.self, from: data) else { throw ServiceError.badAnswer }
        guard let summary = answer.routes.first?.summary else { throw ServiceError.noRoute }
        return TravelEstimate(travelTime: summary.travelTimeInSeconds, freeFlowTime: summary.noTrafficTravelTimeInSeconds)
    }

    public static func routes(from data: Data, mode: TravelMode, language: TripText.Language) throws -> [Route] {
        guard let answer = try? JSONDecoder().decode(Answer.self, from: data) else { throw ServiceError.badAnswer }
        let routes = answer.routes.compactMap { build($0, mode: mode, language: language) }
        guard !routes.isEmpty else { throw ServiceError.noRoute }
        return routes
    }

    private static func build(_ raw: RawRoute, mode: TravelMode, language: TripText.Language) -> Route? {
        let points = (raw.legs ?? []).flatMap { $0.points ?? [] }.map { Coordinate(latitude: $0.latitude, longitude: $0.longitude) }
        let path = RoutePath(points)
        guard path.length > 0 else { return nil }
        // Servisin nokta sıraları, üst üste binen noktalar atılınca kayar; uzaklık yeniden ölçülür.
        var offsets = [0.0]
        for index in points.indices.dropFirst() { offsets.append(offsets[index - 1] + points[index - 1].distance(to: points[index])) }
        let scale = path.length / max(1, raw.summary.lengthInMeters)
        let instructions = raw.guidance?.instructions ?? []
        var lengths: [String: Double] = [:]
        for (index, item) in instructions.enumerated() {
            let end = instructions.dropFirst(index + 1).first?.routeOffsetInMeters ?? raw.summary.lengthInMeters
            if let road = item.road { lengths[road, default: 0] += end - item.routeOffsetInMeters }
        }
        let sections = raw.sections ?? []
        return Route(
            name: lengths.max { ($0.value, $1.key) < ($1.value, $0.key) }?.key ?? "", mode: mode,
            travelTime: raw.summary.travelTimeInSeconds, distance: raw.summary.lengthInMeters,
            hasTolls: sections.contains { $0.sectionType == "TOLL_ROAD" },
            freeFlowTime: mode == .driving ? raw.summary.noTrafficTravelTimeInSeconds : nil,
            congestion: sections.compactMap { section in
                guard section.sectionType == "TRAFFIC", let delay = section.magnitudeOfDelay, delay > 0,
                      offsets.indices.contains(section.startPointIndex), offsets.indices.contains(section.endPointIndex),
                      offsets[section.endPointIndex] > offsets[section.startPointIndex] else { return nil }
                return Congestion(range: offsets[section.startPointIndex]...offsets[section.endPointIndex], level: delay > 2 ? .heavy : .slow)
            },
            startRoad: instructions.first?.road, path: path,
            steps: instructions.compactMap { item in
                turn(item).map { $0.step(at: $0.kind == .arrive ? path.length : item.routeOffsetInMeters * scale, language: language) }
            }
        )
    }

    private static func turn(_ item: Instruction) -> Turn? {
        let name = item.maneuver ?? ""
        let side: Double = name.contains("LEFT") ? -1 : 1
        func angle(_ typical: Double) -> Double {
            let measured = item.turnAngleInDecimalDegrees ?? 0
            return measured * side > 10 ? measured : typical * side
        }
        var turn = Turn(kind: .turn, angle: 0, road: item.road, toward: item.signpostText, exitCode: nil, exitNumber: nil)
        if turn.toward == turn.road { turn.toward = nil }
        switch name {
        case "ARRIVE", "ARRIVE_LEFT", "ARRIVE_RIGHT": turn.kind = .arrive
        case "TURN_LEFT", "TURN_RIGHT": turn.angle = angle(90)
        case "SHARP_LEFT", "SHARP_RIGHT": turn.angle = angle(135)
        case "BEAR_LEFT", "BEAR_RIGHT": turn.angle = angle(35)
        case "KEEP_LEFT", "KEEP_RIGHT": turn.kind = .keep; turn.angle = 32 * side
        case "MAKE_UTURN", "TRY_MAKE_UTURN": turn.kind = .uTurn; turn.angle = 180
        case "TAKE_EXIT", "MOTORWAY_EXIT_LEFT", "MOTORWAY_EXIT_RIGHT":
            turn.kind = .exit
            turn.angle = 35 * side
            turn.exitCode = item.exitNumber
        case "ENTRANCE_RAMP", "ENTER_MOTORWAY", "ENTER_FREEWAY", "ENTER_HIGHWAY": turn.kind = .merge; turn.angle = 32
        case "TAKE_FERRY": turn.kind = .ferry
        case _ where name.hasPrefix("ROUNDABOUT"):
            turn.kind = .roundabout
            turn.angle = item.turnAngleInDecimalDegrees ?? (name.hasSuffix("LEFT") ? -90 : name.hasSuffix("RIGHT") ? 90 : name.hasSuffix("BACK") ? 180 : 0)
            turn.exitNumber = item.roundaboutExitNumber
        default: return nil
        }
        return turn
    }

    private struct Answer: Decodable { var routes: [RawRoute] }
    private struct RawRoute: Decodable {
        struct Summary: Decodable {
            var lengthInMeters: Double
            var travelTimeInSeconds: Double
            var noTrafficTravelTimeInSeconds: Double?
        }
        struct Point: Decodable { var latitude: Double, longitude: Double }
        struct Leg: Decodable { var points: [Point]? }
        struct Section: Decodable {
            var startPointIndex: Int, endPointIndex: Int
            var sectionType: String
            var magnitudeOfDelay: Int?
        }
        struct Guidance: Decodable { var instructions: [Instruction] }
        var summary: Summary
        var legs: [Leg]?
        var sections: [Section]?
        var guidance: Guidance?
    }
    private struct Instruction: Decodable {
        var routeOffsetInMeters: Double
        var maneuver: String?
        var street: String?
        var roadNumbers: [String]?
        var signpostText: String?
        var exitNumber: String?
        var roundaboutExitNumber: Int?
        var turnAngleInDecimalDegrees: Double?
        var road: String? { street ?? roadNumbers?.first }
    }
}

extension Coordinate {
    /// GeoJSON sırası: [boylam, enlem]
    init?(pair: [Double]) {
        guard pair.count >= 2 else { return nil }
        self.init(latitude: pair[1], longitude: pair[0])
    }
}
