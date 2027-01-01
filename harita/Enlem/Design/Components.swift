import EnlemCore
import SwiftUI

/// Ana eylem: dolu siyah (koyu temada beyaz); ekranda en fazla bir tane bulunur.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.button)
            .foregroundStyle(Color.onAction)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(Color.action, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
            .opacity(isEnabled ? 1 : 0.35)
            .pressEffect(configuration.isPressed)
    }
}

/// Kart içindeki küçük düğme. Yolculuğu bitiren düğme kırmızı tondadır.
struct CompactButtonStyle: ButtonStyle {
    var isStop = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.subheadline, weight: .bold))
            .foregroundStyle(isStop ? Color.stopInk : Color.onAction)
            .padding(.horizontal, 20)
            .frame(minHeight: 46)
            .background(isStop ? Color.stopSoft : Color.action, in: .capsule)
            .pressEffect(configuration.isPressed)
    }
}

/// İkincil eylem: gri zemin.
struct SecondaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.subheadline, weight: .semibold))
            .foregroundStyle(Color.actionInk)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(Color.actionSoft, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
            .pressEffect(configuration.isPressed)
    }
}

/// Listedeki dokunulabilir satır ve kartlar.
struct RowButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(.rect)
            .opacity(configuration.isPressed ? 0.55 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

private struct PressEffect: ViewModifier {
    let isPressed: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .scaleEffect(isPressed && !reduceMotion ? 0.975 : 1)
            .animation(.snappy(duration: 0.18), value: isPressed)
    }
}

extension View {
    fileprivate func pressEffect(_ isPressed: Bool) -> some View {
        modifier(PressEffect(isPressed: isPressed))
    }
}

/// Harita üstündeki yuvarlak düğme.
struct MapButton: View {
    let symbol: String
    let label: LocalizedStringKey
    var tint = Color.ink
    var isOn = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 19, weight: .semibold))
                .contentTransition(.symbolEffect(.replace))
                .foregroundStyle(isOn ? Color.actionInk : tint)
                .frame(width: Metrics.controlSize, height: Metrics.controlSize)
                .background(isOn ? Color.actionSoft : .clear, in: .circle)
                .floatingSurface(.circle)
                .contentShape(.circle)
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel(label)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

/// Sembolün durduğu yumuşak daire; listelerde satırları hizalar.
struct SymbolTile: View {
    let symbol: String
    var tone = Tone.green
    var size: CGFloat = 44

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.4, weight: .semibold))
            .foregroundStyle(tone.content)
            .frame(width: size, height: size)
            .background(tone.fill, in: .circle)
            .accessibilityHidden(true)
    }
}

/// Bir yerin liste satırı.
struct PlaceRow: View {
    let symbol: String
    var tone = Tone.green
    let title: String
    let subtitle: String
    var trailing: String?

    var body: some View {
        HStack(spacing: 14) {
            SymbolTile(symbol: symbol, tone: tone)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.row).foregroundStyle(Color.ink).lineLimit(1)
                if !subtitle.isEmpty {
                    Text(subtitle).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1)
                }
            }
            Spacer(minLength: 8)
            if let trailing {
                Text(trailing).font(.note).monospacedDigit().foregroundStyle(Color.inkSecondary)
            }
        }
        .padding(.vertical, 8)
        .accessibilityElement(children: .combine)
    }
}

/// "24 dk" gibi değerler: sayı büyük, birim küçük.
struct MeasureText: View {
    let parts: [Measure]
    var font: Font = .display
    var unitFont: Font = .button

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 5) {
            ForEach(Array(parts.enumerated()), id: \.offset) { _, part in
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text(part.value).font(font).contentTransition(.numericText())
                    Text(part.unit).font(unitFont)
                }
            }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(parts.map(\.text).joined(separator: " "))
    }
}

/// Bölüm başlığı
struct SectionTitle: View {
    let text: LocalizedStringKey
    init(_ text: LocalizedStringKey) { self.text = text }

    var body: some View {
        Text(text)
            .font(.button)
            .foregroundStyle(Color.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Trafiğin yolculuğa etkisi. Rengi gösterge ve zemin taşır; metin her zaman okunaklı kalır.
struct TrafficTag: View {
    let estimate: TravelEstimate

    var body: some View {
        if let level = estimate.level, let delay = estimate.delay {
            HStack(spacing: 6) {
                TrafficBars(level: level)
                switch level {
                case .flowing: Text("Clear roads")
                case .slow, .heavy: Text("+\(TripText.minutes(delay)) min traffic")
                }
            }
            .modifier(Pill(color: level.color))
            .accessibilityElement(children: .combine)
        }
    }
}

/// Kısa bilgi: açık tonlu zemin üstünde küçük yazı
struct Pill: ViewModifier {
    let color: Color

    func body(content: Content) -> some View {
        content
            .font(.note)
            .monospacedDigit()
            .lineLimit(1)
            .minimumScaleFactor(0.8)
            .foregroundStyle(Color.ink)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(color.opacity(0.13), in: .capsule)
    }
}

/// Üç kademeli küçük gösterge: renk körü kullanıcı da yoğunluğu biçiminden okur.
struct TrafficBars: View {
    let level: TrafficLevel

    var body: some View {
        HStack(alignment: .bottom, spacing: 2) {
            ForEach(0..<3) { index in
                Capsule()
                    .fill(index <= level.rawValue ? level.color : Color.inkTertiary.opacity(0.4))
                    .frame(width: 3.5, height: 5 + CGFloat(index) * 3)
            }
        }
        .accessibilityHidden(true)
    }
}

extension TrafficLevel {
    var color: Color {
        switch self {
        case .flowing: .trafficFree
        case .slow: .trafficSlow
        case .heavy: .trafficHeavy
        }
    }
}
