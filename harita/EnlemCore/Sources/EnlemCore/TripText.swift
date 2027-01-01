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

    /// Hız: "90 km/sa"
    public func speed(_ metersPerSecond: Double) -> Measure {
        Measure(
            value: String(Int((metersPerSecond * (usesMiles ? 2.23694 : 3.6)).rounded())),
            unit: usesMiles ? "mph" : language == .turkish ? "km/sa" : "km/h"
        )
    }

    /// Yürüyüşte kalan adım: "1.250 adım". Ortalama adım 76 santimetredir.
    public func steps(_ meters: Double) -> String {
        let count = max(10, stepped(max(0, meters) / 0.76, meters < 760 ? 10 : 50))
        let separator = language == .turkish ? "." : ","
        let text = count < 1000 ? "\(count)" : "\(count / 1000)" + separator + String(String(1000 + count % 1000).dropFirst())
        return text + (language == .turkish ? " adım" : " steps")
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
        let value = halves % 2 == 0 ? "\(halves / 2)" : "\(halves / 2)" + (language == .turkish ? " buçuk" : ".5")
        return value + " " + (language == .turkish ? "kilometre" : value == "1" ? "kilometer" : "kilometers")
    }

    /// `then`: hemen ardından gelen ikinci dönüş
    public func announcement(_ instruction: String, stage: GuidanceEngine.Stage, distance: Double, then next: String? = nil) -> String {
        var sentence = instruction
        if stage != .now {
            let ahead = spokenDistance(distance)
            sentence = language == .turkish ? "\(ahead) sonra, \(lowercasedStart(instruction))" : "In \(ahead), \(lowercasedStart(instruction))"
        }
        if let next { sentence += (language == .turkish ? ", ardından " : ", then ") + lowercasedStart(next) }
        return spoken(sentence)
    }

    public func spokenDuration(_ seconds: TimeInterval) -> String {
        let minutes = Self.minutes(seconds), hours = minutes / 60, rest = minutes % 60
        func part(_ value: Int, _ turkish: String, _ english: String) -> String {
            "\(value) " + (language == .turkish ? turkish : value == 1 ? english : english + "s")
        }
        return [hours > 0 ? part(hours, "saat", "hour") : nil, rest > 0 ? part(rest, "dakika", "minute") : nil]
            .compactMap { $0 }.joined(separator: " ")
    }

    /// Yola çıkarken söylenen cümle
    /// - Parameter name: kullanıcının seçtiği hitap, "Kaptan"
    public func departure(distance: Double, duration: TimeInterval, name: String = "") -> String {
        (name.isEmpty ? "" : name + ", ") + (language == .turkish
            ? "\(name.isEmpty ? "Yolumuz" : "yolumuz") \(spokenDistance(distance)), yaklaşık \(spokenDuration(duration)) sürecek. İyi yolculuklar."
            : "\(name.isEmpty ? "It's" : "it's") \(spokenDistance(distance)), about \(spokenDuration(duration)). Have a good trip.")
    }

    /// Apple'ın tariflerinde yol adları kısaltılır ("Barbaros Blv."); ses bunları harf harf okumasın.
    public func spoken(_ text: String) -> String {
        guard language == .turkish else { return text }
        return Self.expansions.reduce(text) { $0.replacingOccurrences(of: $1.0, with: $1.1, options: .regularExpression) }
    }

    private static let expansions: [(String, String)] = [
        (#"(\d\.\s*)(?:Sk|Sok)\b\.?"#, "$1Sokak"), (#"(\d\.\s*)(?:Cd|Cad)\b\.?"#, "$1Cadde"),
        (#"\b(?:Sk\b\.?|Sok\.)"#, "Sokağı"), (#"\b(?:Cd|Cad)\b\.?"#, "Caddesi"),
        (#"\b(?:Blv|Bulv)\b\.?"#, "Bulvarı"), (#"\b(?:Mh|Mah)\b\.?"#, "Mahallesi"),
        (#"\b([DEO])-(\d)"#, "$1 $2"), (#"\s*/\s*"#, ", ")
    ]

    /// Cümle ortasında ilk harf küçülür; "D100", "E5" gibi yol adları olduğu gibi kalır.
    private func lowercasedStart(_ text: String) -> String {
        guard let first = text.first, first.isUppercase else { return text }
        let rest = text.dropFirst()
        guard let second = rest.first, second.isLowercase else { return text }
        let locale = Locale(identifier: language == .turkish ? "tr_TR" : "en_US")
        return String(first).lowercased(with: locale) + rest
    }
}
