import EnlemCore
import SwiftUI

/// Ana eylem: dolu siyah (koyu temada beyaz); ekranda en fazla bir tane bulunur.
struct PrimaryButtonStyle: ButtonStyle {
    var fill = Color.action
    var ink = Color.onAction
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.button)
            .foregroundStyle(ink)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(fill, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
            .opacity(isEnabled ? 1 : 0.35)
            .pressEffect(configuration.isPressed)
    }
}

/// Kart içindeki küçük düğme
struct CompactButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.subheadline, weight: .bold))
            .foregroundStyle(Color.onAction)
            .padding(.horizontal, 20)
            .frame(minHeight: 46)
            .background(Color.action, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
            .pressEffect(configuration.isPressed)
    }
}

/// İkincil eylem: gri zemin.
struct SecondaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(.subheadline, weight: .semibold))
            .foregroundStyle(Color.ink)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(Color.surfaceRaised, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
            .pressEffect(configuration.isPressed)
    }
}

/// Listedeki dokunulabilir satır ve kartlar.
struct RowButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .contentShape(.rect)
            .opacity(configuration.isPressed ? 0.7 : 1)
            .pressEffect(configuration.isPressed)
    }
}

private struct PressEffect: ViewModifier {
    let isPressed: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .scaleEffect(isPressed && !reduceMotion ? 0.96 : 1)
            .animation(.spring(duration: 0.25, bounce: 0.3), value: isPressed)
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
                .foregroundStyle(isOn ? Color.ink : tint)
                .frame(width: Metrics.controlSize, height: Metrics.controlSize)
                .background(isOn ? Color.surfaceRaised : .clear, in: .circle)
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
    var size: CGFloat = 44

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.4, weight: .semibold))
            .foregroundStyle(Color.ink)
            .frame(width: size, height: size)
            .background(Color.surfaceRaised, in: .circle)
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
                Text(trailing).font(.button).monospacedDigit().foregroundStyle(Color.ink)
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

/// Seçili olanı beyaz çerçeveyle gösteren kutu
struct SelectionFrame: ViewModifier {
    let isSelected: Bool
    var radius = Metrics.controlRadius

    func body(content: Content) -> some View {
        content.overlay {
            RoundedRectangle(cornerRadius: radius, style: .continuous).strokeBorder(isSelected ? Color.ink : .clear, lineWidth: 2.5)
        }
    }
}

/// "Yola çıkmak için kaydır": yanlışlıkla basılmaz, parmağı izler.
struct SlideButton: View {
    let title: LocalizedStringKey
    let action: () -> Void
    @State private var drag: CGFloat = 0
    @State private var isDone = false
    private let knob: CGFloat = 70

    var body: some View {
        GeometryReader { area in
            let reach = max(1, area.size.width - knob)
            ZStack(alignment: .leading) {
                RoundedRectangle(cornerRadius: Metrics.controlRadius, style: .continuous).fill(Color.surfaceRaised)
                Text(title)
                    .font(.button)
                    .foregroundStyle(Color.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .padding(.leading, knob + 8)
                    .padding(.trailing, 12)
                    .frame(maxWidth: .infinity)
                    .opacity(1 - drag / reach * 1.4)
                RoundedRectangle(cornerRadius: Metrics.controlRadius, style: .continuous)
                    .fill(Color.action)
                    .frame(width: knob + drag)
                    .overlay(alignment: .trailing) {
                        Image(systemName: isDone ? "checkmark" : "arrow.right")
                            .font(.system(size: 21, weight: .bold))
                            .foregroundStyle(Color.onAction)
                            .frame(width: knob)
                    }
            }
            .contentShape(.rect)
            .gesture(
                DragGesture(minimumDistance: 4)
                    .onChanged { value in
                        guard !isDone else { return }
                        drag = min(reach, max(0, value.translation.width))
                    }
                    .onEnded { _ in
                        guard !isDone else { return }
                        if drag > reach * 0.72 { finish(reach) } else { withAnimation(.panel) { drag = 0 } }
                    }
            )
        }
        .frame(height: 60)
        .sensoryFeedback(.impact(weight: .medium), trigger: isDone)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(title)
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { finish(0) }
    }

    private func finish(_ reach: CGFloat) {
        isDone = true
        withAnimation(.panel) { drag = reach }
        action()
        // Yola çıkılamazsa (konum izni yoksa) düğme başa döner.
        Task {
            try? await Task.sleep(for: .seconds(1.5))
            isDone = false
            withAnimation(.panel) { drag = 0 }
        }
    }
}
