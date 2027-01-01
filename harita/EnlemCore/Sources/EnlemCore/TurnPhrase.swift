import Foundation

/// Servisten bağımsız bir dönüş. Ekrandaki tabela ve okunan cümle buradan kurulur.
struct Turn: Hashable, Sendable {
    enum Kind: Hashable, Sendable { case turn, keep, merge, exit, roundabout, uTurn, arrive, ferry }

    var kind: Kind
    /// Sağa artı, sola eksi (derece)
    var angle: Double
    /// Girilen yol: "Barbaros Bulvarı", "D100"
    var road: String?
    /// Tabeladaki yön: "Kadıköy, Üsküdar"
    var toward: String?
    var exitCode: String?
    /// Dönel kavşakta kaçıncı çıkış
    var exitNumber: Int?

    var maneuver: Maneuver {
        switch kind {
        case .arrive: return Maneuver(kind: .arrive)
        case .roundabout: return Maneuver(kind: .roundabout, angle: angle)
        case .uTurn: return Maneuver(kind: .uTurn, angle: angle < 0 ? angle : 180)
        case .keep, .merge, .exit, .ferry:
            // Ayrımlarda açı birkaç derecedir; ok yine de tarafı göstermeli.
            return Maneuver(angle: angle == 0 ? 0 : angle < 0 ? min(angle, -32) : max(angle, 32))
        case .turn: return Maneuver(angle: angle)
        }
    }

    func step(at offset: Double, language: TripText.Language) -> RouteStep {
        RouteStep(instruction: sign(language), offset: offset, maneuver: maneuver, road: road, spoken: sentence(language))
    }

    private var isRight: Bool { angle >= 0 }

    // MARK: Tabela

    /// `SignText`in çözdüğü kalıpta yazılır: yol adı büyük, yönü altında.
    private func sign(_ language: TripText.Language) -> String {
        if kind == .arrive { return arrival(language) }
        if language == .english {
            let place = [road.map { "onto " + $0 }, toward.map { "toward " + $0 }].compactMap { $0 }
            return ([englishAction] + place).joined(separator: " ")
        }
        let action = turkishAction
        let opening = kind == .roundabout ? "Dönel kavşakta " : ""
        if let road {
            return opening + (toward.map { $0 + " yönündeki " } ?? "") + road + " istikametine doğru " + action
        }
        if let toward { return opening + toward + " yönüne doğru " + action }
        return opening.isEmpty ? Self.capitalized(action) : opening + action
    }

    private func arrival(_ language: TripText.Language) -> String {
        language == .turkish ? "Varış noktasına ulaştınız" : "You have arrived"
    }

    private var turkishAction: String {
        switch kind {
        case .arrive: "varış noktasına ulaştınız"
        case .ferry: "feribota binin"
        case .uTurn: "U dönüşü yapın"
        case .keep, .merge: isRight ? "sağdan gidin" : "soldan gidin"
        case .exit: (isRight ? "" : "soldan ") + (exitCode.map { $0 + ". " } ?? "") + "çıkıştan çıkın"
        case .roundabout:
            if let exitNumber, let order = Self.turkishOrder(exitNumber) { order + " çıkıştan çıkın" } else { "kavşağı dönün" }
        case .turn:
            switch abs(angle) {
            case ..<18: "düz gidin"
            case ..<52: isRight ? "hafif sağa dönün" : "hafif sola dönün"
            case ..<118: isRight ? "sağa dönün" : "sola dönün"
            default: isRight ? "keskin sağa dönün" : "keskin sola dönün"
            }
        }
    }

    private var englishAction: String {
        let side = isRight ? "right" : "left"
        return switch kind {
        case .arrive: "You have arrived"
        case .ferry: "Take the ferry"
        case .uTurn: "Make a U-turn"
        case .keep, .merge: "Keep \(side)"
        case .exit: exitCode.map { "Take exit \($0)" } ?? "Take the exit"
        case .roundabout: exitNumber.map { "At the roundabout, take the \(TripText(language: .english).exit($0))" } ?? "Go around the roundabout"
        case .turn:
            switch abs(angle) {
            case ..<18: "Continue straight"
            case ..<52: "Take a slight \(side) turn"
            case ..<118: "Turn \(side)"
            default: "Take a sharp \(side) turn"
            }
        }
    }

    // MARK: Ses

    /// Yanındaki kişinin söyleyeceği gibi: "Sağa dönüp Barbaros Bulvarı'na girin"
    private func sentence(_ language: TripText.Language) -> String {
        if kind == .arrive { return language == .turkish ? "Vardınız. Hedefiniz burada." : "You have arrived." }
        if language == .english {
            let place = road.map { "onto " + $0 } ?? toward.map { "toward " + $0 }
            return [englishAction, place].compactMap { $0 }.joined(separator: " ")
        }
        let full = road.map { TripText(language: .turkish).spoken($0) }
        let target = full.map(Self.dative)
        let side = isRight ? "sağ" : "sol"
        switch kind {
        case .arrive: return ""
        case .ferry: return "Feribota binin"
        case .uTurn: return "Uygun yerde U dönüşü yapın"
        case .keep, .merge:
            if let toward { return Self.capitalized(side) + "dan, \(toward) yönünde devam edin" }
            return Self.capitalized(side) + "dan devam edin" + (full.map { ", " + $0 } ?? "")
        case .exit:
            let exit = (isRight ? "" : "soldaki ") + (exitCode.map { $0 + " numaralı " } ?? "") + "çıkıştan çıkın"
            return Self.capitalized((toward ?? full).map { $0 + " yönünde, " + exit } ?? exit)
        case .roundabout:
            let action = exitNumber.flatMap(Self.turkishOrder).map { $0 + " çıkıştan" } ?? "kavşağı dönüp"
            return "Dönel kavşakta " + action + (target.map { (exitNumber == nil ? " " : " çıkıp ") + $0 + " girin" } ?? " çıkın")
        case .turn:
            let way: String
            switch abs(angle) {
            case ..<18: return "Düz devam edin" + (full.map { ", " + $0 } ?? "")
            case ..<52: way = "hafif \(side)a"
            case ..<118: way = side + "a"
            default: way = "keskin \(side)a"
            }
            return Self.capitalized(way) + (target.map { " dönüp \($0) girin" } ?? " dönün")
        }
    }

    /// "Barbaros Bulvarı" → "Barbaros Bulvarı'na", "Lale Sokak" → "Lale Sokağa", "D100" → "D100 yoluna"
    static func dative(_ name: String) -> String {
        guard let last = name.last(where: { $0.isLetter || $0.isNumber }), last.isLetter, name.last == last else { return name + " yoluna" }
        if name.hasSuffix("Sokak") { return name.dropLast(1) + "ğa" }
        if name.hasSuffix("Cadde") { return name + "ye" }
        let vowels = name.lowercased(with: Locale(identifier: "tr_TR")).filter { "aeıioöuü".contains($0) }
        let suffix = vowels.last.map { "aıou".contains($0) ? "a" : "e" } ?? "e"
        let ending = name.split(separator: " ").last.map(String.init) ?? name
        let isVowel = "aeıioöuüAEIİOÖUÜ".contains(last)
        // "Caddesi", "Sokağı", "Yolu" gibi iyelikli adlar n ile bağlanır.
        let isPossessive = ["si", "sı", "su", "sü", "ağı", "varı", "olu", "rüsü", "ydanı", "neli", "eçidi"].contains(where: ending.hasSuffix)
        return name + "'" + (isVowel ? (isPossessive ? "n" : "y") : "") + suffix
    }

    private static func turkishOrder(_ number: Int) -> String? {
        let words = ["birinci", "ikinci", "üçüncü", "dördüncü", "beşinci", "altıncı", "yedinci", "sekizinci"]
        return words.indices.contains(number - 1) ? words[number - 1] : nil
    }

    private static func capitalized(_ text: String) -> String {
        guard let first = text.first else { return "" }
        return (first == "i" ? "İ" : first.uppercased()) + text.dropFirst()
    }
}
