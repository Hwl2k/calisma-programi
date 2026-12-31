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
        if let match = instruction.wholeMatch(of: /(?:(?<toward>.+) yönündeki )?(?<road>.+) istikametine doğru (?<action>.+)/) {
            self.init(primary: String(match.road), toward: match.toward.map(String.init), action: String(match.action))
        } else if let match = instruction.wholeMatch(of: /(?<road>.+) yönüne doğru (?<action>.+)/) {
            self.init(primary: String(match.road), toward: nil, action: String(match.action))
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

    var isRoundabout: Bool {
        let text = action.lowercased() + " " + primary.lowercased()
        return ["dönel kavşa", "döner kavşa", "göbek", "roundabout", "traffic circle", "rotary"].contains { text.contains($0) }
    }
}
