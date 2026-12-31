import Foundation
import Testing
@testable import EnlemCore

@Suite struct TrafficTests {
    @Test(arguments: [
        (1200.0, 1200.0, TrafficLevel.flowing),
        (1290, 1200, .flowing),    // 1,5 dk: fark edilmez
        (3900, 3600, .flowing),    // uzun yolda 5 dk
        (1560, 1200, .slow),
        (2400, 1200, .heavy),
        (200, 100, .flowing)       // iki katı ama 100 saniye
    ])
    func seviye(now: Double, free: Double, expected: TrafficLevel) {
        #expect(TravelEstimate(travelTime: now, freeFlowTime: free).level == expected)
    }

    @Test func bosYolSuresiBilinmiyorsaTahminYok() {
        let e = TravelEstimate(travelTime: 900)
        #expect(e.level == nil && e.delay == nil)
        #expect(TravelEstimate(travelTime: 800, freeFlowTime: 900).delay == 0)
    }

    @Test func geceDort() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "Europe/Istanbul")!
        let evening = calendar.date(from: DateComponents(year: 2027, month: 1, day: 4, hour: 18, minute: 20))!
        let date = TravelEstimate.freeFlowDate(after: evening, calendar: calendar)
        #expect(calendar.dateComponents([.day, .hour, .minute], from: date) == DateComponents(day: 5, hour: 4, minute: 0))
    }

    @Test func cikisSaatleriYarimSaateYuvarlanir() {
        let base = Date(timeIntervalSinceReferenceDate: 1800 * 1000)
        let dates = DeparturePlan.dates(from: base.addingTimeInterval(5 * 60), count: 4)
        #expect(dates.count == 4)
        #expect(dates[0] == base.addingTimeInterval(300))
        #expect(dates[1] == base.addingTimeInterval(1800))
        #expect(dates[3] == base.addingTimeInterval(5400))
        // 18.25'te "18.30" önermek anlamsız; 19.00'dan başlar.
        let late = DeparturePlan.dates(from: base.addingTimeInterval(25 * 60), count: 2)
        #expect(late[1] == base.addingTimeInterval(3600))
    }

    private func plan(_ minutes: [Double]) -> DeparturePlan {
        DeparturePlan(slots: minutes.enumerated().map {
            .init(date: Date(timeIntervalSinceReferenceDate: Double($0.offset) * 1800), travelTime: $0.element * 60)
        })
    }

    @Test func enIyiCikis() {
        let p = plan([48, 52, 44, 31, 30.5, 30, 33])
        #expect(p.best == p.slots[3], "bir dakika için yarım saat daha bekletmez")
        #expect(p.saving == 1020.0)
        #expect(p.level(of: p.slots[1]) == .heavy)
        #expect(p.level(of: p.slots[5]) == .flowing)
    }

    @Test func beklemeyeDegmiyorsaOnermez() {
        #expect(plan([30, 29, 28.5, 31]).saving == nil)
        #expect(plan([30, 40, 50]).saving == nil)
        #expect(plan([]).best == nil)
    }

    @Test func dahaHizliRota() {
        #expect(RerouteAdvice.saving(remaining: 1800, alternative: 1500) == 300)
        #expect(RerouteAdvice.saving(remaining: 1800, alternative: 1680) == nil)
        #expect(RerouteAdvice.saving(remaining: 7200, alternative: 6900) == nil, "iki saatlik yolda 5 dakika için rota değişmez")
    }

    @Test func istekSiniri() {
        var budget = RequestBudget(limit: 3, window: 60)
        #expect((0..<3).allSatisfy { budget.reserve(at: Double($0)) == 0 })
        #expect(budget.available(at: 2) == 0)
        #expect(budget.reserve(at: 10) == 50)      // ilk istek 0'daydı → 60'ta
        #expect(budget.reserve(at: 10) == 51)      // ikincisi 1'deydi → 61'de
        #expect(budget.reserve(at: 200) == 0)
        #expect(budget.available(at: 200) == 2)
    }
}
