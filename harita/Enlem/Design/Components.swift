import EnlemCore
import SwiftUI

/// Ana eylem: koyu temada beyaz, açık temada siyah; ekranda en fazla bir tane bulunur.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.headline, weight: .bold))
            .foregroundStyle(Color.onAction)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(Color.action, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
            .opacity(isEnabled ? 1 : 0.35)
            .pressEffect(configuration.isPressed)
    }
}

/// Kart içindeki küçük dolu düğme.
struct CompactButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.subheadline, weight: .bold))
            .foregroundStyle(Color.onAction)
            .padding(.horizontal, 18)
            .frame(minHeight: 46)
            .background(Color.action, in: .rect(cornerRadius: 13, style: .continuous))
            .pressEffect(configuration.isPressed)
    }
}

/// İkincil eylem: yükseltilmiş yüzey üzerinde.
struct SecondaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.subheadline, weight: .semibold))
            .foregroundStyle(Color.ink)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(
                configuration.isPressed ? Color.surfacePressed : Color.surfaceRaised,
                in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous)
            )
            .pressEffect(configuration.isPressed)
    }
}

/// Siyah-beyaz anahtar: açıkken dolu, kapalıyken sönük.
struct InkToggleStyle: ToggleStyle {
    func makeBody(configuration: Configuration) -> some View {
        Button { configuration.isOn.toggle() } label: {
            HStack(spacing: 12) {
                configuration.label
                Spacer(minLength: 0)
                Capsule()
                    .fill(configuration.isOn ? Color.action : Color.surfacePressed)
                    .frame(width: 52, height: 32)
                    .overlay(alignment: configuration.isOn ? .trailing : .leading) {
                        Circle().fill(configuration.isOn ? Color.onAction : Color.inkSecondary).padding(4)
                    }
                    .animation(.snappy(duration: 0.22), value: configuration.isOn)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .sensoryFeedback(.selection, trigger: configuration.isOn)
        .accessibilityRepresentation { Toggle(isOn: configuration.$isOn) { configuration.label }.toggleStyle(.switch) }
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

/// Harita üstündeki yuvarlak kare düğme.
struct MapButton: View {
    let symbol: String
    let label: LocalizedStringKey
    var isOn = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .semibold))
                .contentTransition(.symbolEffect(.replace))
                .foregroundStyle(isOn ? Color.onAction : Color.ink)
                .frame(width: Metrics.controlSize, height: Metrics.controlSize)
                .background(isOn ? Color.action : .clear, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
                .contentShape(.rect)
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel(label)
        .accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

/// Sembolün durduğu küçük kare; listelerde satırları hizalar.
struct SymbolTile: View {
    let symbol: String
    var size: CGFloat = 44

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.4, weight: .semibold))
            .foregroundStyle(Color.ink)
            .frame(width: size, height: size)
            .background(Color.surfaceRaised, in: .rect(cornerRadius: size * 0.3, style: .continuous))
            .accessibilityHidden(true)
    }
}

/// Bir yerin liste satırı.
struct PlaceRow: View {
    let symbol: String
    let title: String
    let subtitle: String
    var trailing: String?

    var body: some View {
        HStack(spacing: 14) {
            SymbolTile(symbol: symbol)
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
    var unitFont: Font = .system(.headline, weight: .semibold)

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
            .font(.system(.headline, weight: .bold))
            .foregroundStyle(Color.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Trafiğin yolculuğa etkisi. Rengi yalnızca küçük gösterge taşır; metin her zaman okunaklı kalır.
struct TrafficTag: View {
    let estimate: TravelEstimate

    var body: some View {
        if let level = estimate.level, let delay = estimate.delay {
            HStack(spacing: 7) {
                TrafficBars(level: level)
                switch level {
                case .flowing: Text("Clear roads")
                case .slow, .heavy: Text("+\(TripText.minutes(delay)) min traffic")
                }
            }
            .font(.note)
            .monospacedDigit()
            .foregroundStyle(level == .flowing ? Color.inkSecondary : Color.ink)
            .accessibilityElement(children: .combine)
        }
    }
}

/// Üç kademeli küçük gösterge: renk körü kullanıcı da yoğunluğu biçiminden okur.
struct TrafficBars: View {
    let level: TrafficLevel

    var body: some View {
        HStack(alignment: .bottom, spacing: 2) {
            ForEach(0..<3) { index in
                RoundedRectangle(cornerRadius: 1)
                    .fill(index <= level.rawValue ? level.color : Color.inkTertiary.opacity(0.4))
                    .frame(width: 3, height: 5 + CGFloat(index) * 3)
            }
        }
        .accessibilityHidden(true)
    }
}

extension TrafficLevel {
    var color: Color {
        switch self {
        case .flowing: .inkSecondary
        case .slow: .trafficSlow
        case .heavy: .trafficHeavy
        }
    }
}
