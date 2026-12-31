import Foundation

/// Servisin uzun cümlesini tabelaya çevirir. Direksiyondaki kişi cümle okuyamaz:
/// "15 Temmuz Şehitler Köprüsü, Kadıköy yönündeki Barbaros Blv. istikametine doğru sağdan gidin"
/// yerine büyük "Barbaros Blv.", altında "15 Temmuz Şehitler Köprüsü, Kadıköy" yazılır.
/// Tanınmayan cümle olduğu gibi gösterilir; sesli anlatım her zaman cümlenin tamamıdır.
public struct SignText: Hashable, Sendable {
    public var primary: String
    public var toward: String?
    /// Yapılacak hareket: "sağdan gidin", "Turn left"
    var action: String

    public init(_ instruction: String) {
        // "Dönel kavşakta Atatürk Blv. istikametine doğru ikinci çıkıştan çıkın"
        if let opening = Self.roundaboutOpenings.first(where: instruction.hasPrefix) {
            self.init(Self.capitalized(instruction.dropFirst(opening.count)))
            action = opening + action
            return
        }
        if let match = instruction.wholeMatch(
            of: /(?:(?<toward>.+) yönündeki )?(?<road>.+) (?:istikametine doğru|yönüne doğru|otoyolu için|otoyolunda|otoyoluna) (?<action>.+)/
        ) {
            self.init(primary: String(match.road), toward: match.toward.map(String.init), action: String(match.action))
        } else if let match = instruction.wholeMatch(of: /(?<road>.+) yönündeki (?<action>çıkıştan çıkın)/) {
            self.init(primary: String(match.road), toward: nil, action: String(match.action))
        } else if let match = instruction.wholeMatch(of: /(?<action>Keep (?:left|right)) on (?<road>.+?)(?: towards? (?<toward>.+))?/) {
            self.init(primary: String(match.road), toward: match.toward.map(String.init), action: String(match.action))
        } else if let match = instruction.wholeMatch(of: /(?<action>.+?) (?:onto|on to) (?<road>.+?)(?: towards? (?<toward>.+))?/) {
            self.init(primary: String(match.road), toward: match.toward.map(String.init), action: String(match.action))
        } else if let match = instruction.wholeMatch(of: /(?<action>.+?) towards? (?<road>.+)/) {
            self.init(primary: String(match.road), toward: nil, action: String(match.action))
        } else {
            self.init(primary: instruction, toward: nil, action: instruction)
        }
    }

    private init(primary: String, toward: String?, action: String) {
        self.primary = primary
        self.toward = toward
        self.action = action
    }

    enum Side { case left, right }

    /// Cümlenin söylediği taraf. Yol adına bakılmaz: "Sağlık Cd." sağa dönüş değildir.
    var side: Side? {
        let words = action.lowercased().split { !$0.isLetter }
        if words.contains(where: { $0.hasPrefix("sağ") || $0 == "right" }) { return .right }
        if words.contains(where: { $0.hasPrefix("sol") || $0 == "left" }) { return .left }
        return nil
    }

    /// "dönün" gerçek bir dönüş, "gidin" ya da "hafif" şerit ayrımıdır.
    var isFullTurn: Bool {
        let text = action.lowercased()
        return (text.contains("dönün") || text.hasPrefix("turn")) && !text.contains("hafif") && !text.contains("slight")
    }

    /// Otoyoldan çıkış: "K.12. çıkıştan çıkın", "Take exit 13S"
    var isHighwayExit: Bool {
        !isRoundabout && (action.hasSuffix("çıkıştan çıkın") || action.hasPrefix("Take exit ") || action.hasPrefix("Take the exit"))
    }

    /// Otoyol çıkışının tabeladaki numarası: "K.12", "13S"
    public var exitCode: String? {
        guard isHighwayExit else { return nil }
        let match = action.firstMatch(of: /(\S+)\. çıkıştan/) ?? action.firstMatch(of: /Take exit (\S+)/)
        return match.map { String($0.1) }
    }

    public var isRoundabout: Bool {
        let text = action.lowercased()
        return ["dönel kavşa", "döner kavşa", "göbek", "roundabout", "traffic circle", "rotary"].contains { text.contains($0) }
    }

    /// Dönel kavşakta kaçıncı çıkış: "ikinci çıkıştan çıkın", "take the 2nd exit"
    public var exit: Int? {
        guard isRoundabout else { return nil }
        let words = action.lowercased().split { !$0.isLetter && !$0.isNumber }
        for order in [Self.turkishOrder, Self.englishOrder, Self.shortOrder] {
            if let index = order.firstIndex(where: { words.contains($0[...]) }) { return index + 1 }
        }
        return nil
    }

    private static let turkishOrder = ["birinci", "ikinci", "üçüncü", "dördüncü", "beşinci", "altıncı", "yedinci", "sekizinci"]
    private static let englishOrder = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"]
    private static let shortOrder = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"]

    private static let roundaboutOpenings = ["Dönel kavşakta, ", "Dönel kavşakta "]

    /// Servis "Dönel kavşakta," sözünden sonra gelen yol adını küçük harfle başlatıyor: "Dönel kavşakta, atatürk Cd. …"
    public static func tidy(_ instruction: String) -> String {
        let opening = roundaboutOpenings[0]
        guard instruction.hasPrefix(opening), [" istikametine doğru ", " yönüne doğru "].contains(where: instruction.contains) else {
            return instruction
        }
        return opening + capitalized(instruction.dropFirst(opening.count))
    }

    private static func capitalized(_ text: Substring) -> String {
        guard let first = text.first else { return "" }
        let capital = first == "i" ? "İ" : first == "ı" ? "I" : first.uppercased()
        return capital + text.dropFirst()
    }
}
