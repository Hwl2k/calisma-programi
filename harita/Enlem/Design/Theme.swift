import EnlemCore
import SwiftUI

/// Görsel dilin ölçüleri. Yeşil yapılacak işi, mavi konumu ve rotayı, turuncu ile kırmızı trafiği anlatır.
/// Yüzeyler mattır: hareketli haritanın üstünde canlı bulanıklık, her karede yeniden
/// hesaplandığı için akıcılığın en büyük düşmanıdır.
enum Metrics {
    static let edge: CGFloat = 16
    static let cardRadius: CGFloat = 22
    static let controlRadius: CGFloat = 18
    static let controlSize: CGFloat = 50
}

/// Simge dairelerinin ve yumuşak dolguların tonu
enum Tone {
    case green, blue, neutral

    var fill: Color {
        switch self {
        case .green: .actionSoft
        case .blue: .routeSoft
        case .neutral: .surfaceRaised
        }
    }

    var content: Color {
        switch self {
        case .green: .actionInk
        case .blue: .routeInk
        case .neutral: .inkSecondary
        }
    }
}

extension PlaceCategory {
    /// Yolculukla ilgili olanlar mavi, diğerleri yeşildir.
    var tone: Tone {
        switch self {
        case .fuel, .charging, .parking: .blue
        default: .green
        }
    }
}

extension Place {
    var tone: Tone { category?.tone ?? .green }
}

extension Font {
    /// Süre ve uzaklık gibi en önemli sayılar. Yuvarlak kesim göze yumuşak gelir.
    static let display = Font.system(.largeTitle, design: .rounded, weight: .bold).monospacedDigit()
    static let heading = Font.system(.title2, design: .rounded, weight: .bold)
    static let figure = Font.system(.title3, design: .rounded, weight: .semibold).monospacedDigit()
    static let button = Font.system(.headline, design: .rounded, weight: .semibold)
    static let row = Font.system(.body, weight: .semibold)
    static let detail = Font.system(.subheadline)
    static let note = Font.system(.footnote, weight: .medium)
}

extension Animation {
    /// Paneller ve düğmeler
    static let panel = Animation.snappy(duration: 0.34, extraBounce: 0)
    /// Sayı ve renk değişimleri
    static let value = Animation.smooth(duration: 0.4)
}

extension View {
    /// Harita üstünde duran kart: mat zemin, ince kenar, yumuşak gölge.
    func floatingSurface(_ shape: some InsettableShape = RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)) -> some View {
        background {
            shape.fill(Color.surface).shadow(color: .black.opacity(0.16), radius: 10, y: 4)
        }
        .overlay { shape.strokeBorder(Color.hairline, lineWidth: 1) }
    }

    /// Panelin içindeki yumuşak kart
    func card() -> some View {
        background(Color.surfaceRaised, in: .rect(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}
