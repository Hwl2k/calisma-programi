import EnlemCore
import SwiftUI

/// "Ne zaman çıkmalı?": önümüzdeki dört saatte çıkış saatine göre yol süresi.
/// Sütunlar sıfırdan başlar; kısaltılmış eksen farkı olduğundan büyük gösterirdi.
struct DepartureChart: View {
    let plan: DeparturePlan
    @State private var picked: DeparturePlan.Slot?

    private var focus: DeparturePlan.Slot? { picked ?? (plan.saving == nil ? plan.slots.first : plan.best) }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Text("When to leave").font(.system(.headline, weight: .bold)).foregroundStyle(Color.ink)
                headline.font(.detail).foregroundStyle(Color.inkSecondary)
            }
            bars
        }
        .padding(16)
        .background(Color.surfaceRaised, in: .rect(cornerRadius: Metrics.cardRadius, style: .continuous))
        .sensoryFeedback(.selection, trigger: picked)
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("departures")
    }

    private var headline: Text {
        if let picked {
            return Text("Leave \(TripText.clock(picked.date)), arrive \(TripText.clock(picked.date.addingTimeInterval(picked.travelTime)))")
        }
        if let best = plan.best, let saving = plan.saving {
            return Text("Leaving at \(TripText.clock(best.date)) saves \(TripText.current.durationText(saving))")
        }
        return Text("Now is as good as it gets")
    }

    private var bars: some View {
        let focusIndex = plan.slots.firstIndex { $0 == focus } ?? 0
        return HStack(alignment: .bottom, spacing: 0) {
            ForEach(Array(plan.slots.enumerated()), id: \.element.id) { index, slot in
                let isFocused = index == focusIndex
                VStack(spacing: 6) {
                    // Her sütuna sayı yazılmaz; yalnızca bakılan sütun konuşur.
                    label(
                        "\(TripText.minutes(slot.travelTime))", height: 16,
                        font: .system(.footnote, weight: .bold).width(.expanded), color: .ink
                    )
                    .opacity(isFocused ? 1 : 0)
                    UnevenRoundedRectangle(topLeadingRadius: 4, topTrailingRadius: 4, style: .continuous)
                        .fill(color(slot))
                        .frame(width: 20, height: max(6, 84 * slot.travelTime / max(plan.longest, 1)))
                        .opacity(isFocused ? 1 : 0.5)
                    label(
                        index == 0 ? String(localized: "Now") : TripText.shortClock(slot.date), height: 14,
                        font: .system(.caption2, weight: isFocused ? .bold : .medium), color: isFocused ? .ink : .inkTertiary
                    )
                    // Seçili saatin iki yanındaki yazılar ona değmesin diye gizlenir.
                    .opacity(isFocused || index.isMultiple(of: 2) && abs(index - focusIndex) > 1 ? 1 : 0)
                }
                .frame(maxWidth: .infinity)
                .contentShape(.rect)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(index == 0 ? String(localized: "Now") : TripText.clock(slot.date))
                .accessibilityValue(TripText.current.durationText(slot.travelTime))
                .accessibilityAddTraits(isFocused ? [.isButton, .isSelected] : .isButton)
                .accessibilityAction { picked = slot }
            }
        }
        .frame(height: 126, alignment: .bottom)
        .overlay {
            // Dokunulan ya da üzerinden yatay geçilen sütun seçilir; dikey hareket listeyi kaydırır.
            GeometryReader { proxy in
                Color.clear
                    .contentShape(.rect)
                    .gesture(SpatialTapGesture().onEnded { pick(at: $0.location.x, of: proxy.size.width) })
                    .simultaneousGesture(
                        DragGesture(minimumDistance: 8).onChanged { drag in
                            guard abs(drag.translation.width) > abs(drag.translation.height) else { return }
                            pick(at: drag.location.x, of: proxy.size.width)
                        }
                    )
            }
            .accessibilityHidden(true)
        }
        .animation(.snappy(duration: 0.2), value: picked)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }

    /// Yazı sütundan geniş olabilir; paneli genişletmesin diye yerleşime katılmaz.
    private func label(_ text: String, height: CGFloat, font: Font, color: Color) -> some View {
        Color.clear
            .frame(height: height)
            .overlay { Text(verbatim: text).font(font).monospacedDigit().foregroundStyle(color).fixedSize() }
    }

    private func pick(at x: CGFloat, of width: CGFloat) {
        let index = Int(x / width * CGFloat(plan.slots.count))
        guard plan.slots.indices.contains(index), picked != plan.slots[index] else { return }
        picked = plan.slots[index]
    }

    /// Yol açıkken sütun nötrdür; renk yalnızca trafik varken görünür.
    private func color(_ slot: DeparturePlan.Slot) -> Color {
        switch plan.level(of: slot) {
        case .flowing: .ink
        case .slow: .trafficSlow
        case .heavy: .trafficHeavy
        }
    }
}
