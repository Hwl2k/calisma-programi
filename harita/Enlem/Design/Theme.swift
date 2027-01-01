import EnlemCore
import SwiftUI

/// Görsel dilin ölçüleri. Arayüz siyah ve beyazdır; mavi yalnızca konumu, yeşil, turuncu ve kırmızı trafiği ve yoldaki uyarıları anlatır.
/// Yüzeyler mattır: hareketli haritanın üstünde canlı bulanıklık, her karede yeniden
/// hesaplandığı için akıcılığın en büyük düşmanıdır.
enum Metrics {
    static let edge: CGFloat = 16
    static let cardRadius: CGFloat = 14
    static let controlRadius: CGFloat = 12
    static let controlSize: CGFloat = 50
}

extension Font {
    /// Süre ve uzaklık gibi en önemli sayılar.
    static let display = Font.system(.largeTitle, weight: .bold).monospacedDigit()
    static let heading = Font.system(.title2, weight: .bold)
    static let figure = Font.system(.title3, weight: .semibold).monospacedDigit()
    static let button = Font.system(.headline, weight: .semibold)
    static let row = Font.system(.body, weight: .medium)
    static let detail = Font.system(.subheadline)
    static let note = Font.system(.footnote)
}

extension Animation {
    /// Paneller ve düğmeler
    static let panel = Animation.snappy(duration: 0.34, extraBounce: 0)
    /// Art arda beliren kart ve satırlar
    static let reveal = Animation.spring(duration: 0.45, bounce: 0.12)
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

    /// Listedeki sırasına göre hafif gecikmeyle yerine oturur.
    func rises(_ index: Int) -> some View { modifier(Rise(index: index)) }

    /// Panelin içindeki yumuşak kart
    func card() -> some View {
        background(Color.surfaceRaised, in: .rect(cornerRadius: Metrics.cardRadius, style: .continuous))
    }
}

private struct Rise: ViewModifier {
    let index: Int
    @State private var isShown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .opacity(isShown ? 1 : 0)
            .offset(y: isShown || reduceMotion ? 0 : 22)
            .onAppear { withAnimation(.reveal.delay(Double(min(index, 6)) * 0.05)) { isShown = true } }
    }
}
