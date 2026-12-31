import Foundation

/// Apple, bir dakikada 50'den fazla yol tarifi isteğini reddeder. İstekleri kayan pencerede sayar
/// ve sınır dolunca ne kadar beklenmesi gerektiğini söyler.
public struct RequestBudget: Sendable {
    public let limit: Int
    public let window: TimeInterval
    private var stamps: [TimeInterval] = []

    public init(limit: Int = 45, window: TimeInterval = 60) {
        self.limit = limit
        self.window = window
    }

    /// Bir istek hakkı ayırır; isteğin yapılabilmesi için beklenecek süreyi (saniye) döndürür.
    public mutating func reserve(at now: TimeInterval) -> TimeInterval {
        stamps.removeAll { $0 <= now - window }
        let start = stamps.count < limit ? now : max(now, stamps[stamps.count - limit] + window)
        stamps.append(start)
        return start - now
    }

    /// Beklemeden yapılabilecek istek sayısı.
    public func available(at now: TimeInterval) -> Int {
        max(0, limit - stamps.count { $0 > now - window })
    }
}
