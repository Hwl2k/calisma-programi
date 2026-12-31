import Foundation

/// Servisten gelen ham adım: `length` metre gidilir, sonunda `instruction` uygulanır.
public struct RawStep: Sendable {
    public var instruction: String
    public var notice: String?
    public var length: Double
    public var end: Coordinate

    public init(instruction: String, notice: String? = nil, length: Double, end: Coordinate) {
        self.instruction = instruction
        self.notice = notice
        self.length = length
        self.end = end
    }
}

extension RouteStep {
    /// Ham adımları rota çizgisine yerleştirir ve dönüş açısını kavşağın geometrisinden ölçer.
    public static func steps(from raw: [RawStep], along path: RoutePath) -> [RouteStep] {
        var steps: [RouteStep] = []
        var position = 0.0
        let useful = raw.filter { !$0.instruction.isEmpty }
        for (index, step) in useful.enumerated() {
            let instruction = SignText.tidy(step.instruction)
            if index == useful.count - 1 {
                steps.append(RouteStep(
                    instruction: instruction, notice: step.notice, offset: path.length,
                    maneuver: Maneuver(kind: .arrive)
                ))
                break
            }
            // Adımın bittiği nokta, beklenen uzaklık çevresinde aranır; aynı kavşaktan
            // iki kez geçen rotada yanlış geçişe takılmaz.
            let expected = position + step.length
            let range = position...max(position, min(path.length, expected + max(60, step.length * 0.2)))
            position = path.project(step.end, in: range)?.offset ?? min(path.length, expected)
            steps.append(RouteStep(
                instruction: instruction, notice: step.notice, offset: position,
                maneuver: maneuver(at: position, sign: SignText(instruction), path: path)
            ))
        }
        return steps
    }

    private static func maneuver(at offset: Double, sign: SignText, path: RoutePath) -> Maneuver {
        let before = path.bearing(at: max(0, offset - 34), ahead: 28)
        if sign.isRoundabout { return roundabout(at: offset, from: before, path: path) }
        let after = path.bearing(at: offset + 8, ahead: 28)
        var angle = Heading.delta(from: before, to: after)
        // Otoyol ayrımlarında açı birkaç derecedir; tarafı cümle belirler.
        if let side = sign.side ?? (sign.isHighwayExit ? exitSide(at: offset, from: before, path: path) : nil) {
            let least: Double = sign.isFullTurn ? 60 : 32
            if side == .right { angle = max(angle, least) } else { angle = min(angle, -least) }
        }
        return Maneuver(angle: angle)
    }

    /// Çıkış rampasının ayrıldığı taraf. Yolun kendi virajı düşülür; ayrım belli değilse sağdır.
    private static func exitSide(at offset: Double, from before: Double, path: RoutePath) -> SignText.Side {
        let approach = Heading.delta(from: path.bearing(at: max(0, offset - 134), ahead: 28), to: before)
        let ramp = Heading.delta(from: before, to: path.bearing(at: offset + 66, ahead: 28))
        return ramp - approach < -8 ? .left : .right
    }

    /// Dönel kavşakta açı girişten değil çıkıştan okunur: çizginin kıvrılmayı bıraktığı yere bakılır.
    private static func roundabout(at offset: Double, from before: Double, path: RoutePath) -> Maneuver {
        func isStraight(at distance: Double) -> Bool {
            let bearings = (0..<4).map { path.bearing(at: distance + Double($0) * 8, ahead: 8) }
            return bearings.allSatisfy { abs(Heading.delta(from: bearings[0], to: $0)) < 10 }
        }
        var exit = offset + 16
        while exit < min(offset + 300, path.length - 34), !isStraight(at: exit) { exit += 4 }
        // Sağdan akan trafikte kavşağa sağa kırarak girilir; sola kırılıyorsa akış saat yönündedir.
        let entry = Heading.delta(from: before, to: path.bearing(at: offset + 3, ahead: 10))
        return Maneuver(
            kind: .roundabout, angle: Heading.delta(from: before, to: path.bearing(at: exit, ahead: 25)), isClockwise: entry < -15
        )
    }
}

extension RoutePath {
    /// Bu rotanın `offset`ten sonrasının ne kadarı diğer rotayla aynı yoldan gidiyor (0...1)?
    public func overlap(with other: RoutePath, from offset: Double = 0) -> Double {
        let rest = length - offset
        guard rest > 1 else { return 1 }
        let samples = min(60, max(8, Int(rest / 150)))
        let near = (0..<samples).count { index in
            let point = coordinate(at: offset + rest * (Double(index) + 0.5) / Double(samples))
            return (other.project(point)?.lateral ?? .infinity) < 30
        }
        return Double(near) / Double(samples)
    }
}
