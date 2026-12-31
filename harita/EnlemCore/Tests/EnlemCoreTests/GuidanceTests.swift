import Foundation
import Testing
@testable import EnlemCore

@Suite struct GuidanceTests {
    /// Rotayı baştan sona sanal sürüşle gider ve olayları toplar.
    private func drive(_ route: Route, dt: TimeInterval = 1) -> (engine: GuidanceEngine, events: [GuidanceEngine.Event]) {
        var engine = GuidanceEngine(route: route)
        var simulator = RouteSimulator(route: route, cruise: route.mode == .driving ? 14 : 1.5)
        var events: [GuidanceEngine.Event] = []
        var guardCount = 0
        while !engine.progress.hasArrived, guardCount < 5000 {
            events += engine.update(with: simulator.advance(by: dt))
            guardCount += 1
        }
        return (engine, events)
    }

    @Test func rotayiTamamlar() {
        let (engine, events) = drive(Fixtures.cityRoute())
        #expect(engine.progress.hasArrived)
        #expect(events.last == .arrived)
        #expect(events.filter { $0 == .arrived }.count == 1)
        #expect(!events.contains(.offRoute))
        #expect(engine.progress.remaining < 30)
    }

    @Test func herDonusOnceHazirlatilirSonraSoylenir() {
        let (_, events) = drive(Fixtures.cityRoute())
        for step in 1...2 {
            let stages = events.compactMap { event -> GuidanceEngine.Stage? in
                if case .approach(step, let stage, _) = event { return stage }
                return nil
            }
            #expect(stages.suffix(2) == [.prepare, .now], "adım \(step): \(stages)")
            #expect(stages == stages.sorted())
            #expect(Set(stages).count == stages.count, "aynı uyarı iki kez söylenmemeli")
        }
    }

    @Test func kalanYolHicArtmaz() {
        let route = Fixtures.cityRoute()
        var engine = GuidanceEngine(route: route)
        var simulator = RouteSimulator(route: route, cruise: 14)
        var last = Double.infinity
        for i in 0..<120 {
            var s = simulator.advance(by: 1)
            // ±6 m GPS titremesi
            s.coordinate = s.coordinate.offset(meters: Double(i % 7), bearing: Double((i * 73) % 360))
            _ = engine.update(with: s)
            #expect(engine.progress.remaining <= last + 0.001)
            last = engine.progress.remaining
        }
    }

    @Test func rotadanCikisBirkacSaniyeSonraBildirilir() {
        let route = Fixtures.cityRoute()
        var engine = GuidanceEngine(route: route)
        for t in 0..<20 {
            _ = engine.update(with: Fixtures.sample(route.path.coordinate(at: Double(t) * 14), course: 0, time: Double(t)))
        }
        // Dönüşü beklemeden batıya sapıyor.
        let turnOff = route.path.coordinate(at: 280)
        var reported: Int?
        for t in 0..<20 {
            let c = turnOff.offset(meters: Double(t) * 14, bearing: 270)
            let events = engine.update(with: Fixtures.sample(c, course: 270, time: 20 + Double(t)))
            if events.contains(.offRoute) { reported = reported ?? t }
        }
        let second = reported ?? 99
        #expect(second >= 4 && second <= 9, "bildirim saniyesi: \(second)")
        #expect(engine.progress.isOffRoute)
    }

    @Test func tekHataliOlcumRotadanCikarmaz() {
        let route = Fixtures.cityRoute()
        var engine = GuidanceEngine(route: route)
        var events: [GuidanceEngine.Event] = []
        for t in 0..<40 {
            var c = route.path.coordinate(at: Double(t) * 12)
            if t == 15 { c = c.offset(meters: 140, bearing: 90) }
            events += engine.update(with: Fixtures.sample(c, course: 0, time: Double(t)))
        }
        #expect(!events.contains(.offRoute))
        #expect(engine.progress.traveled > 440)
    }

    @Test func dusukDogruluklluOlcumYokSayilir() {
        let route = Fixtures.cityRoute()
        var engine = GuidanceEngine(route: route)
        _ = engine.update(with: Fixtures.sample(route.path.coordinate(at: 100), time: 0))
        let before = engine.progress
        _ = engine.update(with: Fixtures.sample(route.path.coordinate(at: 900), time: 1, accuracy: 400))
        #expect(engine.progress == before)
    }

    @Test func tersYondeGidisYakalanir() {
        let route = Fixtures.cityRoute()
        var engine = GuidanceEngine(route: route)
        var events: [GuidanceEngine.Event] = []
        for t in 0..<12 {
            let c = route.path.coordinate(at: 700 - Double(t) * 10)
            events += engine.update(with: Fixtures.sample(c, speed: 10, course: 180, time: Double(t)))
        }
        #expect(events.contains(.offRoute))
    }

    @Test func canliTrafikKalanSureyiGunceller() {
        let route = Fixtures.cityRoute(travelTime: 240)
        var engine = GuidanceEngine(route: route)
        _ = engine.update(with: Fixtures.sample(route.path.coordinate(at: 1200), time: 0))
        #expect(abs(engine.progress.remainingTime - 120) < 2)
        engine.refresh(remainingTime: 300)
        #expect(engine.progress.remainingTime == 300)
        _ = engine.update(with: Fixtures.sample(route.path.coordinate(at: 1800), time: 50))
        #expect(abs(engine.progress.remainingTime - 150) < 3)
    }

    @Test func yuruyusteUyarilarYakinda() {
        let (engine, events) = drive(Fixtures.cityRoute(mode: .walking, travelTime: 1800))
        #expect(engine.progress.hasArrived)
        for case .approach(_, _, let distance) in events { #expect(distance <= 40) }
    }

    @Test func adimsizRotaCokmez() {
        var route = Fixtures.cityRoute()
        route.steps = []
        let (engine, _) = drive(route)
        #expect(engine.progress.hasArrived)
    }
}

@Suite struct MotionTests {
    /// Saniyede bir gelen, titreyen ölçümler 60 fps'te geri gitmeden ve sıçramadan akmalı.
    @Test func imlecAkiciIlerler() {
        var interpolator = ProgressInterpolator()
        let speed = 14.0
        var values: [Double] = []
        var nextFix = 0.0
        for frame in 0..<(60 * 20) {
            let t = Double(frame) / 60
            if t >= nextFix {
                let noise = [0.0, 3, -4, 2, -2, 5, -3][Int(nextFix) % 7]
                interpolator.ingest(speed * t + noise, speed: speed, at: t)
                nextFix += 1
            }
            values.append(interpolator.advance(to: t))
        }
        let steps = zip(values.dropFirst(), values).map { $0 - $1 }
        #expect(steps.allSatisfy { $0 >= 0 }, "imleç geri gitmemeli")
        #expect(steps.max()! < speed / 60 * 1.8, "tek karede sıçrama: \(steps.max()!)")
        // Kareler arası hız değişimi gözle görülmeyecek kadar küçük olmalı.
        let jerks = zip(steps.dropFirst(), steps).map { abs($0 - $1) }
        #expect(jerks.max()! < 0.02, "hız sıçraması: \(jerks.max()!)")
        #expect(abs(values.last! - speed * 20) < 8)
    }

    @Test func olcumKesilinceSonsuzaDekGitmez() {
        var interpolator = ProgressInterpolator()
        interpolator.ingest(100, speed: 20, at: 0)
        var value = 0.0
        for frame in 0..<1800 { value = interpolator.advance(to: Double(frame) / 60) }
        // 2 saniyelik tahmin (40 m) ve durma payı; 30 saniye boyunca sürüklense 700 m olurdu.
        #expect(value >= 139 && value < 150)
    }

    @Test func uzakOlcumeAtlar() {
        var interpolator = ProgressInterpolator()
        interpolator.ingest(0, speed: 10, at: 0)
        _ = interpolator.advance(to: 0)
        interpolator.ingest(5000, speed: 10, at: 1)
        #expect(interpolator.advance(to: 1.02) > 4990)
    }

    @Test func pusulaKisaYoldanDoner() {
        var smoother = HeadingSmoother(value: 350)
        var previous = 350.0
        for _ in 0..<240 {
            let value = smoother.advance(toward: 20, dt: 1.0 / 60)
            #expect(Heading.delta(from: previous, to: value) >= 0)
            previous = value
        }
        #expect(abs(Heading.delta(from: smoother.value, to: 20)) < 0.5)
    }

    @Test func kameraGecisi() {
        let a = CameraPose(center: Fixtures.start, distance: 16_000, pitch: 0, heading: 350)
        let b = CameraPose(center: Fixtures.start.offset(meters: 900, bearing: 90), distance: 1000, pitch: 60, heading: 20)
        let end = a.mixed(with: b, 1)
        #expect(end.center.distance(to: b.center) < 0.01 && abs(end.distance - 1000) < 1e-6 && end.pitch == 60)
        let middle = a.mixed(with: b, 0.5)
        #expect(abs(middle.distance - 4000) < 1, "16 km ile 1 km'nin görsel ortası 4 km")
        #expect(abs(Heading.delta(from: middle.heading, to: 5)) < 1e-6)
    }

    @Test func kameraKavsagaYaklasincaIner() {
        let far = FollowCamera.distance(speed: 25, toManeuver: 2000, mode: .driving)
        let near = FollowCamera.distance(speed: 25, toManeuver: 50, mode: .driving)
        #expect(far > 1000)
        #expect(near < 500)
        // 320 m sınırında süreklilik
        let a = FollowCamera.distance(speed: 25, toManeuver: 320.1, mode: .driving)
        let b = FollowCamera.distance(speed: 25, toManeuver: 319.9, mode: .driving)
        #expect(abs(a - b) < 5)
    }
}
