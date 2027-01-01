import Foundation
import Testing
@testable import EnlemCore

/// Yanıt örnekleri servislerin belgelerindeki biçimdedir; yer adları uydurmadır.
@Suite struct RouteServiceTests {
    private let osrm = Data("""
    {"code":"Ok","routes":[{"distance":1500,"duration":240,"geometry":{"type":"LineString","coordinates":[[29,41],[29,41.005],[29.005,41.005],[29.01,41.005]]},
    "legs":[{"steps":[
      {"distance":556,"name":"Lale Sokak","mode":"driving","maneuver":{"type":"depart","bearing_before":0,"bearing_after":0}},
      {"distance":420,"name":"Barbaros Bulvarı","mode":"driving","maneuver":{"type":"turn","modifier":"right","bearing_before":0,"bearing_after":90}},
      {"distance":200,"name":"Barbaros Bulvarı","mode":"driving","maneuver":{"type":"new name","modifier":"straight","bearing_before":90,"bearing_after":90}},
      {"distance":30,"name":"","mode":"driving","maneuver":{"type":"roundabout","modifier":"right","exit":2,"bearing_before":90,"bearing_after":120}},
      {"distance":194,"name":"","ref":"D100","mode":"driving","maneuver":{"type":"exit roundabout","modifier":"right","exit":2,"bearing_before":60,"bearing_after":92}},
      {"distance":0,"name":"","mode":"driving","maneuver":{"type":"arrive","bearing_before":90,"bearing_after":0}}
    ]}]}]}
    """.utf8)

    @Test func acikRota() throws {
        let route = try #require(OpenRoutes.routes(from: osrm, mode: .driving, language: .turkish).first)
        #expect(route.name == "Barbaros Bulvarı" && route.startRoad == "Lale Sokak" && route.travelTime == 240)
        #expect(route.steps.count == 3)   // düz giden ad değişikliği ve kavşak çıkışı ayrı adım değildir
        let turn = route.steps[0]
        #expect(turn.maneuver == Maneuver(angle: 90))
        #expect(SignText(turn.instruction).primary == "Barbaros Bulvarı")
        #expect(turn.spoken == "Sağa dönüp Barbaros Bulvarı'na girin")
        let round = route.steps[1]
        #expect(round.maneuver.kind == .roundabout && abs(round.maneuver.angle - 2) < 0.1 && round.road == "D100")
        #expect(SignText(round.instruction).exit == 2 && SignText(round.instruction).primary == "D100")
        #expect(round.spoken == "Dönel kavşakta ikinci çıkıştan çıkıp D100 yoluna girin")
        #expect(route.steps[2].maneuver.kind == .arrive && route.steps[2].offset == route.path.length)
        #expect(route.road(before: 0) == "Lale Sokak" && route.road(before: 1) == "Barbaros Bulvarı")
    }

    @Test func ingilizceCumle() throws {
        let route = try #require(OpenRoutes.routes(from: osrm, mode: .driving, language: .english).first)
        #expect(route.steps[0].instruction == "Turn right onto Barbaros Bulvarı")
        #expect(SignText(route.steps[1].instruction).exit == 2)
    }

    @Test func rotaYoksa() {
        #expect(throws: ServiceError.noRoute) { try OpenRoutes.routes(from: Data(#"{"code":"NoRoute"}"#.utf8), mode: .driving, language: .turkish) }
        #expect(throws: ServiceError.badAnswer) { try OpenRoutes.routes(from: Data("<html>".utf8), mode: .driving, language: .turkish) }
    }

    @Test func trafikliRota() throws {
        let data = Data("""
        {"routes":[{"summary":{"lengthInMeters":980,"travelTimeInSeconds":600,"noTrafficTravelTimeInSeconds":400},
        "legs":[{"points":[{"latitude":41,"longitude":29},{"latitude":41.005,"longitude":29},{"latitude":41.005,"longitude":29.005}]}],
        "sections":[{"startPointIndex":1,"endPointIndex":2,"sectionType":"TRAFFIC","magnitudeOfDelay":3},{"startPointIndex":0,"endPointIndex":2,"sectionType":"TRAVEL_MODE"}],
        "guidance":{"instructions":[
          {"routeOffsetInMeters":0,"maneuver":"DEPART","street":"Lale Sokak"},
          {"routeOffsetInMeters":556,"maneuver":"TURN_RIGHT","street":"Gül Caddesi","turnAngleInDecimalDegrees":88},
          {"routeOffsetInMeters":980,"maneuver":"ARRIVE","street":"Gül Caddesi"}]}}]}
        """.utf8)
        let route = try #require(TrafficRoutes.routes(from: data, mode: .driving, language: .turkish).first)
        #expect(route.freeFlowTime == 400 && route.congestion.count == 1 && route.congestion[0].level == .heavy)
        #expect(abs(route.congestion[0].range.lowerBound - 556) < 2)
        #expect(route.steps.map(\.maneuver.kind) == [.turn, .arrive])
        #expect(route.steps[0].spoken == "Sağa dönüp Gül Caddesi'ne girin")
        #expect(try TrafficRoutes.estimate(from: data).delay == 200)
    }

    @Test(arguments: [
        ("Barbaros Bulvarı", "Barbaros Bulvarı'na"), ("Moda Caddesi", "Moda Caddesi'ne"), ("Çevre Yolu", "Çevre Yolu'na"),
        ("Lale Sokak", "Lale Sokağa"), ("Gül Sokağı", "Gül Sokağı'na"), ("E5", "E5 yoluna"), ("Bağdat", "Bağdat'a"), ("Boğaziçi Köprüsü", "Boğaziçi Köprüsü'ne")
    ])
    func yonelme(name: String, expected: String) { #expect(Turn.dative(name) == expected) }
}

@Suite struct PlaceServiceTests {
    @Test func aramaSonucu() throws {
        let data = Data("""
        {"features":[
          {"geometry":{"coordinates":[29.01,41.02],"type":"Point"},"properties":{"osm_id":5,"osm_type":"N","osm_key":"amenity","osm_value":"cafe","name":"Köşe Kahve","street":"Lale Sokak","housenumber":"12","city":"İstanbul"}},
          {"geometry":{"coordinates":[29.02,41.03],"type":"Point"},"properties":{"osm_id":6,"osm_type":"W","osm_key":"place","osm_value":"house","street":"Gül Caddesi","housenumber":"3","district":"Moda"}}
        ]}
        """.utf8)
        let places = try OpenPlaces.places(from: data)
        #expect(places[0].name == "Köşe Kahve" && places[0].address == "Lale Sokak 12, İstanbul" && places[0].category == .coffee && places[0].id == "N5")
        #expect(places[1].name == "Gül Caddesi 3" && places[1].address == "Moda")
        #expect(OpenPlaces.nearby(.food, around: Fixtures.start).absoluteString.contains("osm_tag=amenity:restaurant&osm_tag=amenity:fast_food"))
    }
}

@Suite struct AlertTests {
    @Test func olaylar() throws {
        let data = Data("""
        {"incidents":[
          {"geometry":{"type":"LineString","coordinates":[[29.0,41.004],[29.0,41.005]]},"properties":{"id":"a","iconCategory":1,"delay":240,"events":[{"description":"Kaza"}]}},
          {"geometry":{"type":"Point","coordinates":[29.1,41.1]},"properties":{"id":"b","iconCategory":8}},
          {"geometry":{"type":"Point","coordinates":[29.1,41.1]},"properties":{"id":"c","iconCategory":6,"delay":20}}
        ]}
        """.utf8)
        let alerts = try TrafficIncidents.alerts(from: data)
        #expect(alerts.map(\.kind) == [.crash, .closed])
        #expect(alerts[0].coordinate.latitude == 41.004)
    }

    @Test func yaklasincaBirKez() {
        let route = Fixtures.cityRoute()
        var watcher = AlertWatcher(path: route.path)
        watcher.set([
            RoadAlert(id: "1", kind: .police, coordinate: route.path.coordinate(at: 900)),
            RoadAlert(id: "2", kind: .crash, coordinate: Fixtures.start.offset(meters: 400, bearing: 90))   // başka yolda
        ])
        #expect(watcher.advance(to: 0, speed: 12) == nil)
        let ahead = watcher.advance(to: 600, speed: 12)
        #expect(ahead?.alert.id == "1" && abs((ahead?.distance ?? 0) - 300) < 2)
        #expect(watcher.advance(to: 650, speed: 12) == nil)
    }

    @Test func isaretEskir() {
        var log = ReportLog()
        let now = Date(timeIntervalSinceReferenceDate: 0)
        log.add(.police, at: Fixtures.start, date: now)
        log.add(.camera, at: Fixtures.start, date: now)
        log.add(.police, at: Fixtures.start, date: now.addingTimeInterval(60))
        #expect(log.current(at: now.addingTimeInterval(120)).count == 2)
        #expect(log.current(at: now.addingTimeInterval(3 * 3600)).map(\.kind) == [.camera])
    }
}

@Suite struct WalkingTextTests {
    @Test func adimlar() {
        #expect(TripText(language: .turkish).steps(950) == "1.250 adım")
        #expect(TripText(language: .english).steps(80) == "110 steps")
        #expect(TripText(language: .turkish).departure(distance: 14_000, duration: 1440, name: "Kaptan").hasPrefix("Kaptan, yolumuz 14 kilometre"))
    }
}

@Suite struct TransitTests {
    private let data = Data("""
    {"itineraries":[{"duration":1500,"startTime":"2027-01-01T10:00:00Z","endTime":"2027-01-01T10:25:00Z","transfers":0,"legs":[
      {"mode":"WALK","startTime":"2027-01-01T10:00:00Z","endTime":"2027-01-01T10:05:00Z","distance":300,"from":{"name":"START","lat":41.0,"lon":29.0},"to":{"name":"Birinci","lat":41.002,"lon":29.0},"legGeometry":{"points":"","precision":6,"length":0}},
      {"mode":"SUBWAY","startTime":"2027-01-01T10:07:00Z","endTime":"2027-01-01T10:20:00Z","realTime":false,"routeShortName":"M4","routeColor":"E0218A","headsign":"Son Durak","from":{"name":"Birinci","lat":41.002,"lon":29.0},"to":{"name":"Dördüncü","lat":41.032,"lon":29.0},
       "intermediateStops":[{"name":"İkinci","lat":41.012,"lon":29.0},{"name":"Üçüncü","lat":41.022,"lon":29.0}],"legGeometry":{"points":"_p~iF~ps|U_ulLnnqC","precision":5,"length":2}},
      {"mode":"WALK","startTime":"2027-01-01T10:20:00Z","endTime":"2027-01-01T10:25:00Z","from":{"name":"Dördüncü","lat":41.032,"lon":29.0},"to":{"name":"END","lat":41.035,"lon":29.0},"legGeometry":{"points":"","precision":6,"length":0}}
    ]}]}
    """.utf8)

    @Test func seferler() throws {
        let plan = try #require(OpenTransit.plans(from: data).first)
        #expect(plan.duration == 1500 && plan.rides.map(\.line) == ["M4"])
        let ride = plan.rides[0]
        #expect(ride.vehicle == .metro && ride.color == "E0218A" && ride.stops.map(\.name) == ["İkinci", "Üçüncü", "Dördüncü"])
        #expect(ride.path.count == 2 && abs(ride.path[0].latitude - 38.5) < 0.001 && abs(ride.path[1].longitude + 120.95) < 0.001)
    }

    @Test func inmedenHaberVerir() throws {
        var follower = TransitFollower(plan: try #require(OpenTransit.plans(from: data).first))
        func at(_ latitude: Double) -> [TransitFollower.Event] { follower.update(Coordinate(latitude: latitude, longitude: 29)) }
        #expect(at(41.002).isEmpty && follower.legIndex == 1 && follower.stopsLeft == 3)
        #expect(at(41.012).isEmpty && follower.stopsLeft == 2)
        #expect(at(41.022) == [.alightNext(leg: 1)])
        #expect(at(41.022).isEmpty)
        #expect(at(41.032) == [.alightNow(leg: 1)] && follower.legIndex == 2)
        #expect(at(41.035) == [.arrived])
    }
}

@Suite struct StyleTests {
    @Test func geceGunduz() throws {
        func hour(_ text: String) throws -> Date { try Date(text, strategy: .iso8601) }
        #expect(try Daylight.isNight(at: Fixtures.start, hour("2027-01-01T00:00:00Z")))
        #expect(try !Daylight.isNight(at: Fixtures.start, hour("2027-01-01T10:00:00Z")))
        #expect(try Daylight.isNight(at: Fixtures.start, hour("2027-01-01T16:00:00Z")))   // 19.00
        #expect(try !Daylight.isNight(at: Fixtures.start, hour("2027-06-21T16:00:00Z")))
        #expect(try abs(Daylight.sunElevation(at: Fixtures.start, hour("2027-06-21T10:05:00Z")) - 72.4) < 0.6)
    }

    @Test(arguments: [true, false]) func stil(isDark: Bool) throws {
        let json = MapStyle(isDark: isDark, language: "tr", trafficKey: "deneme").json
        let object = try #require(JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any])
        let sources = try #require(object["sources"] as? [String: Any]), layers = try #require(object["layers"] as? [[String: Any]])
        let ids = layers.compactMap { $0["id"] as? String }
        #expect(Set(ids).count == layers.count)
        #expect(layers.allSatisfy { $0["type"] as? String == "background" || sources[$0["source"] as? String ?? ""] != nil })
        #expect(!MapStyle(isDark: isDark, language: "tr").json.contains("tomtom"))
        // Stili dışarıda denetlemek için: WALT_STIL=<klasör>
        if let folder = ProcessInfo.processInfo.environment["WALT_STIL"] {
            try Data(json.utf8).write(to: URL(filePath: folder).appending(path: "walt-stil-\(isDark ? "siyah" : "beyaz").json"))
        }
    }
}
