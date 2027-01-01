import EnlemCore
import SwiftUI

/// Sürüş sırasında alt panel: varış saati, kalan süre ve yol; yukarı çekince bütün adımlar.
struct NavigationPanel: View {
    let session: NavigationSession
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(spacing: 0) {
            // Kapalı panel dar olsa da kalan süre küçülmez.
            Group { if session.hasArrived { arrival } else { summary } }
                .fixedSize(horizontal: false, vertical: true)
            RevealedByPanel { steps }
        }
    }

    private var summary: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 1) {
                MeasureText(
                    parts: session.remainingTime, font: .system(.title, weight: .bold).monospacedDigit(),
                    unitFont: .button
                )
                .foregroundStyle(Color.actionInk)
                HStack(spacing: 6) {
                    Text(session.remaining.text)
                    Text(verbatim: "·")
                    Text(verbatim: TripText.clock(session.arrival))
                    Text("arrival")
                }
                .font(.detail)
                .monospacedDigit()
                .foregroundStyle(Color.inkSecondary)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: 0)
            Button(session.isPreview ? "Close" : "End") { model.endNavigation() }
                .buttonStyle(CompactButtonStyle(isStop: true))
                .accessibilityIdentifier("end")
        }
        .padding(.horizontal, 20)
        .padding(.top, 24)
        .padding(.bottom, 14)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .animation(.value, value: session.remainingTime)
        .animation(.value, value: session.remaining)
    }

    private var arrival: some View {
        HStack(spacing: 14) {
            SymbolTile(symbol: "checkmark", size: 48)
            VStack(alignment: .leading, spacing: 2) {
                Text("You have arrived").font(.heading).foregroundStyle(Color.ink)
                Text(session.destination.name).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1)
            }
            Spacer()
            Button("Done") { model.endNavigation() }
                .buttonStyle(CompactButtonStyle())
                .accessibilityIdentifier("done")
        }
        .padding(.horizontal, Metrics.edge)
        .padding(.top, 26)
        .padding(.bottom, 14)
    }

    private var steps: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                ForEach(Array(session.route.steps.enumerated().dropFirst(session.stepIndex)), id: \.offset) { index, step in
                    HStack(spacing: 16) {
                        ManeuverGlyph(maneuver: step.maneuver, size: 28).foregroundStyle(Color.actionInk)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(step.instruction).font(.body).foregroundStyle(Color.ink)
                            if let notice = step.notice {
                                Text(notice).font(.note).foregroundStyle(Color.inkSecondary)
                            }
                        }
                        Spacer(minLength: 8)
                        Text(TripText.current.distance(length(of: index)).text)
                            .font(.note).monospacedDigit().foregroundStyle(Color.inkSecondary)
                    }
                    .padding(.vertical, 14)
                    .overlay(alignment: .top) { Rectangle().fill(Color.hairline).frame(height: 1) }
                    .accessibilityElement(children: .combine)
                }
            }
            .padding(.horizontal, Metrics.edge)
        }
    }

    private func length(of index: Int) -> Double {
        let steps = session.route.steps
        return steps[index].offset - (index > 0 ? steps[index - 1].offset : 0)
    }
}
