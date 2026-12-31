import SwiftUI

/// Görsel dilin ölçüleri. Arayüz siyah-beyazdır; renk yalnızca trafiği anlatır.
/// Yüzeyler mattır: hareketli haritanın üstünde canlı bulanıklık, her karede yeniden
/// hesaplandığı için akıcılığın en büyük düşmanıdır.
enum Metrics {
    static let edge: CGFloat = 16
    static let cardRadius: CGFloat = 18
    static let controlRadius: CGFloat = 14
    static let controlSize: CGFloat = 48
}

extension Font {
    /// Süre ve uzaklık gibi en önemli sayılar. Geniş kesim, araç göstergesi duygusu verir.
    static let display = Font.system(.largeTitle, weight: .bold).width(.expanded).monospacedDigit()
    static let heading = Font.system(.title2, weight: .bold).width(.expanded)
    static let figure = Font.system(.title3, weight: .bold).width(.expanded).monospacedDigit()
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
            shape.fill(Color.surface).shadow(color: .black.opacity(0.28), radius: 14, y: 6)
        }
        .overlay { shape.strokeBorder(Color.hairline, lineWidth: 1) }
    }
}
