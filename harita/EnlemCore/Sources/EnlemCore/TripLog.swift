import Foundation

/// Biten bir yolculuğun özeti. Geçilen yerler tutulmaz; yalnızca sayılar saklanır.
public struct TripRecord: Codable, Hashable, Sendable, Identifiable {
    public var id: UUID
    public var destination: String
    public var start: Date
    public var end: Date
    /// Metre
    public var distance: Double
    /// Durarak geçen süre
    public var stopped: TimeInterval
    /// En yüksek hız (m/sn)
    public var topSpeed: Double
    /// Yola çıkarken hesaplanan süre
    public var planned: TimeInterval
    public var hasArrived: Bool

    public init(
        id: UUID = UUID(), destination: String, start: Date, end: Date, distance: Double,
        stopped: TimeInterval, topSpeed: Double, planned: TimeInterval, hasArrived: Bool
    ) {
        self.id = id
        self.destination = destination
        self.start = start
        self.end = end
        self.distance = distance
        self.stopped = stopped
        self.topSpeed = topSpeed
        self.planned = planned
        self.hasArrived = hasArrived
    }

    public var duration: TimeInterval { max(0, end.timeIntervalSince(start)) }
    public var averageSpeed: Double { duration > 0 ? distance / duration : 0 }

    /// Hesaplanandan ne kadar geç kalındı; eksi değer erken varıştır. Varılmadıysa karşılaştırılmaz.
    public var delay: TimeInterval? { hasArrived ? duration - planned : nil }
}

/// Sürüş boyunca konum ölçümlerinden özeti biriktirir.
public struct TripRecorder: Sendable {
    public let start: Date
    public let planned: TimeInterval
    public private(set) var distance = 0.0
    public private(set) var stopped: TimeInterval = 0
    public private(set) var topSpeed = 0.0
    private var last: LocationSample?

    /// Bundan kısa yolculuk kaydedilmez.
    public static let shortest = 300.0

    public init(start: Date, planned: TimeInterval) {
        self.start = start
        self.planned = planned
    }

    public mutating func ingest(_ sample: LocationSample) {
        guard sample.accuracy >= 0, sample.accuracy <= 50 else { return }
        defer { last = sample }
        if let speed = sample.speed, sample.accuracy <= 25 { topSpeed = max(topSpeed, speed) }
        guard let last, sample.time > last.time else { return }
        let elapsed = sample.time - last.time
        // Dururken konum birkaç metre oynar; hız biliniyorsa yol ondan hesaplanır. Tünel gibi uzun aralarda kuş uçuşu alınır.
        if elapsed <= 5, let now = sample.speed, let before = last.speed {
            distance += (now + before) / 2 * elapsed
        } else {
            distance += last.coordinate.distance(to: sample.coordinate)
        }
        if elapsed <= 60, let speed = sample.speed, speed < 1 { stopped += elapsed }
    }

    public func record(to destination: String, at end: Date, hasArrived: Bool) -> TripRecord? {
        guard distance >= Self.shortest else { return nil }
        return TripRecord(
            destination: destination, start: start, end: end, distance: distance,
            stopped: min(stopped, max(0, end.timeIntervalSince(start))), topSpeed: topSpeed, planned: planned, hasArrived: hasArrived
        )
    }
}

/// Geçmiş yolculuklar, en yenisi üstte. Yalnızca telefonda durur.
public struct TripLog: Codable, Hashable, Sendable {
    public private(set) var trips: [TripRecord] = []

    public static let limit = 200

    public struct Total: Hashable, Sendable {
        public var count = 0
        public var distance = 0.0
        public var duration: TimeInterval = 0
    }

    public init() {}

    public mutating func add(_ trip: TripRecord) {
        trips.insert(trip, at: 0)
        if trips.count > Self.limit { trips.removeLast(trips.count - Self.limit) }
    }

    public mutating func clear() { trips = [] }

    public func total(since date: Date) -> Total {
        trips.filter { $0.start >= date }.reduce(into: Total()) { total, trip in
            total.count += 1
            total.distance += trip.distance
            total.duration += trip.duration
        }
    }
}
