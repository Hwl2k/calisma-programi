import Foundation

/// Büyük yazılan sayı ve yanındaki küçük birim: "24" + "dk".
public struct Measure: Hashable, Sendable {
    public var value: String
    public var unit: String

    public init(value: String, unit: String) {
        self.value = value
        self.unit = unit
    }

    public var text: String { value + " " + unit }
}

/// Uzaklık, süre ve sesli anons metinleri. Sayı ile birimi ayrı verir; tasarım ikisini farklı boyda yazar.
public struct TripText: Hashable, Sendable {
    public enum Language: Hashable, Sendable { case turkish, english }

    public var language: Language
    public var usesMiles: Bool

    public init(language: Language, usesMiles: Bool = false) {
        self.language = language
        self.usesMiles = usesMiles
    }

    // MARK: Uzaklık

    public func distance(_ meters: Double) -> Measure {
        let meters = max(0, meters)
        if usesMiles {
            let miles = meters / 1609.344
            if miles < 0.1 { return Measure(value: String(stepped(meters * 3.28084, 50)), unit: "ft") }
            return Measure(value: decimal(miles), unit: "mi")
        }
        if meters < 995 { return Measure(value: String(stepped(meters, meters < 300 ? 10 : 50)), unit: "m") }
        return Measure(value: decimal(meters / 1000), unit: "km")
    }

    private func stepped(_ value: Double, _ step: Double) -> Int {
        Int((value / step).rounded() * step)
    }

    /// 10'un altında bir ondalık: "1,2"; üstünde tam sayı: "24".
    private func decimal(_ value: Double) -> String {
        let tenths = Int((value * 10).rounded())
        if tenths >= 100 { return String(Int(value.rounded())) }
        if tenths % 10 == 0 { return String(tenths / 10) }
        return "\(tenths / 10)" + (language == .turkish ? "," : ".") + "\(tenths % 10)"
    }

    // MARK: Süre

    public func duration(_ seconds: TimeInterval) -> [Measure] {
        let minutes = Self.minutes(seconds)
        let hour = language == .turkish ? "sa" : "hr", minute = language == .turkish ? "dk" : "min"
        if minutes < 60 { return [Measure(value: String(minutes), unit: minute)] }
        var parts = [Measure(value: String(minutes / 60), unit: hour)]
        if minutes % 60 > 0 { parts.append(Measure(value: String(minutes % 60), unit: minute)) }
        return parts
    }

    public func durationText(_ seconds: TimeInterval) -> String {
        duration(seconds).map(\.text).joined(separator: " ")
    }

    /// Ekranda gösterilen dakika; en az 1.
    public static func minutes(_ seconds: TimeInterval) -> Int {
        max(1, Int((seconds / 60).rounded()))
    }

    /// Dönel kavşakta çıkışın sırası: "2. çıkış", "2nd exit"
    public func exit(_ number: Int) -> String {
        guard language == .english else { return "\(number). çıkış" }
        let ending = switch number { case 1: "st"; case 2: "nd"; case 3: "rd"; default: "th" }
        return "\(number)\(ending) exit"
    }

    /// Otoyol çıkışının numarası: "Çıkış K.12", "Exit 13S"
    public func exit(_ code: String) -> String {
        (language == .turkish ? "Çıkış " : "Exit ") + code
    }

    // MARK: Sesli yönlendirme

    public func spokenDistance(_ meters: Double) -> String {
        if usesMiles {
            let miles = meters / 1609.344
            if miles < 0.19 {
                let feet = max(50, stepped(meters * 3.28084, meters < 60 ? 50 : 100))
                return "\(feet) " + (language == .turkish ? "fit" : "feet")
            }
            let value = decimal(miles)
            return value + " " + (language == .turkish ? "mil" : value == "1" ? "mile" : "miles")
        }
        if meters < 950 {
            let step: Double = meters < 100 ? 10 : meters < 300 ? 50 : 100
            return "\(max(10, stepped(meters, step))) " + (language == .turkish ? "metre" : "meters")
        }
        // Konuşurken yarım kilometreden ince ayrıntı gereksiz.
        let halves = Int((meters / 500).rounded())
        let value = halves % 2 == 0 ? "\(halves / 2)" : "\(halves / 2)" + (language == .turkish ? ",5" : ".5")
        return value + " " + (language == .turkish ? "kilometre" : value == "1" ? "kilometer" : "kilometers")
    }

    public func announcement(_ instruction: String, stage: GuidanceEngine.Stage, distance: Double) -> String {
        guard stage != .now else { return instruction }
        let ahead = spokenDistance(distance)
        return language == .turkish ? "\(ahead) sonra, \(lowercasedStart(instruction))" : "In \(ahead), \(lowercasedStart(instruction))"
    }

    /// Cümle ortasında ilk harf küçülür; "D100", "E5" gibi yol adları olduğu gibi kalır.
    private func lowercasedStart(_ text: String) -> String {
        guard let first = text.first, first.isUppercase else { return text }
        let rest = text.dropFirst()
        guard let second = rest.first, second.isLowercase else { return text }
        let locale = Locale(identifier: language == .turkish ? "tr_TR" : "en_US")
        return String(first).lowercased(with: locale) + rest
    }
}
