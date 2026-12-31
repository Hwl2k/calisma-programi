import Foundation
import Testing
@testable import EnlemCore

@Suite struct GeometryTests {
    @Test func bilinenUzaklik() {
        // Galata Kulesi – Kız Kulesi: yaklaşık 2,6 km
        let galata = Coordinate(latitude: 41.02566, longitude: 28.97416)
        let kiz = Coordinate(latitude: 41.02109, longitude: 29.00413)
        #expect(abs(galata.distance(to: kiz) - 2565) < 30)
        #expect(galata.distance(to: galata) == 0)
    }

    @Test func yonler() {
        let c = Fixtures.start
        for bearing in [0.0, 45, 90, 180, 270, 359] {
            let target = c.offset(meters: 500, bearing: bearing)
            #expect(abs(Heading.delta(from: c.bearing(to: target), to: bearing)) < 0.05)
            #expect(abs(c.distance(to: target) - 500) < 0.01)
        }
    }

    @Test(arguments: [(350.0, 10.0, 20.0), (10, 350, -20), (0, 180, 180), (90, 45, -45), (-10, 370, 20)])
    func aciFarkiKisaYoldan(from: Double, to: Double, expected: Double) {
        #expect(abs(Heading.delta(from: from, to: to) - expected) < 1e-9)
    }

    @Test func rotaUzunluguVeKonum() {
        let path = Fixtures.cityRoute().path
        #expect(abs(path.length - 2400) < 1)
        #expect(path.coordinate(at: -5) == path.coordinates.first)
        #expect(path.coordinate(at: 99_999) == path.coordinates.last)
        let middle = path.coordinate(at: 512.5)
        #expect(abs(Fixtures.start.distance(to: middle) - 512.5) < 0.5)
    }

    @Test func rotaYonuDonustenSonraDegisir() {
        let path = Fixtures.cityRoute().path
        #expect(abs(Heading.delta(from: 0, to: path.bearing(at: 400))) < 1)
        #expect(abs(Heading.delta(from: 90, to: path.bearing(at: 1400))) < 1)
        #expect(abs(Heading.delta(from: 0, to: path.bearing(at: 2399))) < 1)
    }

    @Test func izdusum() throws {
        let path = Fixtures.cityRoute().path
        let onRoad = path.coordinate(at: 1300)
        let aside = onRoad.offset(meters: 12, bearing: 0)
        let p = try #require(path.project(aside))
        #expect(abs(p.offset - 1300) < 1)
        #expect(abs(p.lateral - 12) < 0.2)
        // Aralık verilince dışına çıkmaz.
        let limited = try #require(path.project(aside, in: 0...900))
        #expect(limited.offset <= 925)
    }

    @Test func sureBalonuRotalarinAyrildigiYerdeDurur() throws {
        // Ortak başlayıp ayrılan iki rota: balon ortak parçada durmamalı.
        let shared = Fixtures.line(from: Fixtures.start, bearing: 0, length: 1000)
        let a = RoutePath(shared + Fixtures.line(from: shared.last!, bearing: 45, length: 1000))
        let b = RoutePath(shared + Fixtures.line(from: shared.last!, bearing: 315, length: 1000))
        let lateral = try #require(b.project(a.distinctPoint(from: [b]))?.lateral)
        #expect(lateral > 300)
        #expect(a.distinctPoint(from: []) == a.coordinate(at: a.length / 2))
    }

    @Test func tekrarEdenVeEksikNoktalar() {
        let c = Fixtures.start
        #expect(RoutePath([c, c, c]).length == 0)
        #expect(RoutePath([]).project(c) == nil)
        #expect(RoutePath([c, c]).project(c) == nil)
        #expect(RoutePath([c]).bearing(at: 10) == 0)
    }

    @Test(arguments: [(0.0, Maneuver.Kind.straight), (-30, .slight), (88, .turn), (-140, .sharp), (175, .uTurn)])
    func manevraTuru(angle: Double, kind: Maneuver.Kind) {
        #expect(Maneuver(angle: angle).kind == kind)
        #expect(Maneuver(angle: angle).isLeft == (angle < 0))
    }
}
