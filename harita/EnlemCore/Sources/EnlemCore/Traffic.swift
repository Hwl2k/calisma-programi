import Foundation

/// Trafiğin yolculuğa etkisi. Arayüzde renk yalnızca bunun için kullanılır.
public enum TrafficLevel: Int, Comparable, Codable, Sendable {
    case flowing, slow, heavy

    public static func < (a: TrafficLevel, b: TrafficLevel) -> Bool { a.rawValue < b.rawValue }
}

/// Şu anki süre ile yolun boş olduğu saatteki sürenin karşılaştırması.
public struct TravelEstimate: Hashable, Sendable {
    public var travelTime: TimeInterval
    /// Aynı yolun gece, trafiksiz süresi; bilinmiyorsa nil.
    public var freeFlowTime: TimeInterval?

    public init(travelTime: TimeInterval, freeFlowTime: TimeInterval? = nil) {
        self.travelTime = travelTime
        self.freeFlowTime = freeFlowTime
    }

    /// Trafiğin eklediği süre (saniye).
    public var delay: TimeInterval? {
        freeFlowTime.map { max(0, travelTime - $0) }
    }

    /// Kısa yolda oran, uzun yolda dakika yanıltır; ikisi birlikte değerlendirilir.
    public var level: TrafficLevel? {
        guard let freeFlowTime, freeFlowTime > 0, let delay else { return nil }
        let ratio = travelTime / freeFlowTime
        if delay < 120 || ratio < 1.15 { return .flowing }
        return ratio < 1.5 ? .slow : .heavy
    }

    /// Trafiksiz sürenin ölçüleceği an: bir sonraki 04.00.
    public static func freeFlowDate(after now: Date, calendar: Calendar = .current) -> Date {
        calendar.nextDate(after: now, matching: DateComponents(hour: 4, minute: 0), matchingPolicy: .nextTime)
            ?? now.addingTimeInterval(86_400)
    }
}

/// "Ne zaman çıkmalı?": önümüzdeki saatlerde çıkış saatine göre yol süresi.
public struct DeparturePlan: Hashable, Sendable {
    public struct Slot: Hashable, Sendable, Identifiable {
        public var date: Date
        public var travelTime: TimeInterval
        public var id: Date { date }

        public init(date: Date, travelTime: TimeInterval) {
            self.date = date
            self.travelTime = travelTime
        }
    }

    public var slots: [Slot]

    public init(slots: [Slot]) {
        self.slots = slots.sorted { $0.date < $1.date }
    }

    /// İlk an şimdi; sonrakiler yarım saatlere yuvarlanır.
    public static func dates(from now: Date, count: Int = 9, step: TimeInterval = 1800) -> [Date] {
        guard count > 0 else { return [] }
        // Bir sonraki yarım saat 10 dakikadan yakınsa şimdiyle neredeyse aynıdır; atlanır.
        var next = (now.timeIntervalSinceReferenceDate / step).rounded(.up) * step
        if next - now.timeIntervalSinceReferenceDate < 600 { next += step }
        return [now] + (0..<count - 1).map { Date(timeIntervalSinceReferenceDate: next + Double($0) * step) }
    }

    public var longest: TimeInterval { slots.map(\.travelTime).max() ?? 0 }
    public var shortest: TimeInterval { slots.map(\.travelTime).min() ?? 0 }

    /// En kısa süreye bir dakikadan yakın olan ilk çıkış: boşuna bekletmez.
    public var best: Slot? {
        slots.first { $0.travelTime <= shortest + 60 }
    }

    /// Şimdi yerine en iyi saatte çıkmanın kazandırdığı süre. Üç dakikadan azsa önermeye değmez.
    public var saving: TimeInterval? {
        guard let now = slots.first, let best, best != now else { return nil }
        let gain = now.travelTime - best.travelTime
        return gain >= 180 ? gain : nil
    }

    public func level(of slot: Slot) -> TrafficLevel {
        TravelEstimate(travelTime: slot.travelTime, freeFlowTime: shortest).level ?? .flowing
    }
}

/// Yoldayken bulunan başka rotaya geçmeye değer mi?
public enum RerouteAdvice {
    /// En az 3 dakika ve kalan sürenin en az onda biri kazanılmalı.
    public static func saving(remaining: TimeInterval, alternative: TimeInterval) -> TimeInterval? {
        let gain = remaining - alternative
        return gain >= max(180, remaining * 0.1) ? gain : nil
    }
}
