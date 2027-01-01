import Foundation

public enum TravelMode: String, Codable, Sendable, CaseIterable {
    case driving, transit, walking, cycling
}

/// Rotadaki bir dönüş ya da yön değişikliği.
public struct Maneuver: Hashable, Sendable {
    public enum Kind: Hashable, Sendable {
        case depart, straight, slight, turn, sharp, uTurn, roundabout, arrive
    }

    public var kind: Kind
    /// Gelinen yola göre dönüş açısı: sağa artı, sola eksi (derece).
    public var angle: Double
    /// Dönel kavşakta dolaşma yönü. Sağdan akan trafikte (Türkiye) saat yönünün tersidir.
    public var isClockwise: Bool

    public init(kind: Kind, angle: Double = 0, isClockwise: Bool = false) {
        self.kind = kind
        self.angle = angle
        self.isClockwise = isClockwise
    }

    /// Kavşağın gerçek geometrisinden dönüş türü. Metne bakmadığı için her dilde çalışır.
    public init(angle: Double) {
        self.angle = angle
        isClockwise = false
        switch abs(angle) {
        case ..<18: kind = .straight
        case ..<52: kind = .slight
        case ..<118: kind = .turn
        case ..<158: kind = .sharp
        default: kind = .uTurn
        }
    }

    public var isLeft: Bool { angle < 0 }
}

/// Rotanın bir adımı: `offset` noktasında yapılacak manevra ve ondan sonraki yol.
public struct RouteStep: Hashable, Sendable {
    public var instruction: String
    public var notice: String?
    /// Manevranın rota başından uzaklığı (metre)
    public var offset: Double
    public var maneuver: Maneuver
    /// Dönüşten sonra girilen yol
    public var road: String?
    /// Sesli anlatım; yoksa `instruction` okunur
    public var spoken: String?

    public init(instruction: String, notice: String? = nil, offset: Double, maneuver: Maneuver, road: String? = nil, spoken: String? = nil) {
        self.instruction = instruction
        self.notice = notice
        self.offset = offset
        self.maneuver = maneuver
        self.road = road
        self.spoken = spoken
    }
}

/// Başlangıçtan varışa tek bir yol seçeneği.
public struct Route: Hashable, Sendable, Identifiable {
    public let id: UUID
    public var name: String
    public var mode: TravelMode
    /// Trafik dahil tahmini süre (saniye)
    public var travelTime: TimeInterval
    /// Servisin bildirdiği uzunluk (metre); ekranda bu gösterilir.
    public var distance: Double
    public var hasTolls: Bool
    public var notices: [String]
    /// Yol boşken sürecek süre; trafik bilinmiyorsa nil
    public var freeFlowTime: TimeInterval?
    public var congestion: [Congestion]
    /// Yola çıkılan cadde
    public var startRoad: String?
    public var path: RoutePath
    public var steps: [RouteStep]

    public init(
        id: UUID = UUID(), name: String, mode: TravelMode, travelTime: TimeInterval, distance: Double,
        hasTolls: Bool = false, notices: [String] = [], freeFlowTime: TimeInterval? = nil, congestion: [Congestion] = [],
        startRoad: String? = nil, path: RoutePath, steps: [RouteStep]
    ) {
        self.id = id
        self.name = name
        self.mode = mode
        self.travelTime = travelTime
        self.distance = distance
        self.hasTolls = hasTolls
        self.notices = notices
        self.freeFlowTime = freeFlowTime
        self.congestion = congestion
        self.startRoad = startRoad
        self.path = path
        self.steps = steps
    }

    /// `stepIndex` sıradaki dönüşken üzerinde olduğumuz cadde
    public func road(before stepIndex: Int) -> String? {
        stepIndex == 0 ? startRoad : steps.indices.contains(stepIndex - 1) ? steps[stepIndex - 1].road : nil
    }

    public static func == (a: Route, b: Route) -> Bool { a.id == b.id }
    public func hash(into hasher: inout Hasher) { hasher.combine(id) }
}
