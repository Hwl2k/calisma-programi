import EnlemCore
import SwiftUI

/// Yarım ekran çağrı kartı. Ana düğme zaman doldukça boşalır; basılmazsa kart kendiliğinden kapanır.
struct CallCard: View {
    let call: NavigationSession.Call
    let session: NavigationSession

    var body: some View {
        Group {
            switch call.kind {
            case let .offer(offer): OfferCard(offer: offer, call: call, session: session)
            case let .alert(alert): AlertCard(alert: alert, call: call, session: session)
            }
        }
        .padding(18)
        .overlay {
            RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(edge, lineWidth: 2.5)
        }
        .padding(.horizontal, 10)
        .padding(.top, 20)
        .padding(.bottom, 6)
        .sensoryFeedback(.warning, trigger: call.start, condition: { _, _ in true })
        .onAppear { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("call-card")
    }

    private var edge: Color {
        if case let .alert(alert) = call.kind { alert.kind.color } else { .ink }
    }
}

private struct OfferCard: View {
    let offer: NavigationSession.Offer
    let call: NavigationSession.Call
    let session: NavigationSession

    var body: some View {
        let text = TripText.current, now = Date.now
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: 8) {
                Label("Faster route", systemImage: session.route.mode.symbol)
                    .foregroundStyle(Color.onAction).modifier(Chip(fill: .action))
                Text("Just opened").foregroundStyle(Color.ink).modifier(Chip(fill: .surfaceRaised))
                Spacer()
                CardClose { session.declineCall() }
            }
            Text("Save \(text.durationText(offer.saving))")
                .font(.system(size: 38, weight: .bold)).monospacedDigit()
                .foregroundStyle(Color.ink).lineLimit(1).minimumScaleFactor(0.7)
                .padding(.top, 6)
            Text(verbatim: summary).font(.detail).foregroundStyle(Color.inkSecondary)
            Rectangle().fill(Color.hairline).frame(height: 1).padding(.vertical, 14)
            HStack(alignment: .top, spacing: 14) {
                VStack(spacing: 0) {
                    Circle().fill(Color.ink).frame(width: 9, height: 9)
                    Rectangle().fill(Color.ink).frame(width: 2)
                    Rectangle().fill(Color.ink).frame(width: 9, height: 9)
                }
                .padding(.top, 7)
                .padding(.bottom, 24)
                .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 12) {
                    row("Current route, \(session.remainingTime.map(\.text).joined(separator: " "))", session.route.name)
                    row(
                        "New route, \(text.durationText(offer.route.travelTime))",
                        [offer.route.name, String(localized: "\(TripText.clock(now.addingTimeInterval(offer.route.travelTime))) arrival")]
                            .filter { !$0.isEmpty }.joined(separator: ", ")
                    )
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            DrainingButton(title: "Take this route", call: call) { session.acceptOffer() }
                .accessibilityIdentifier("accept")
                .padding(.top, 16)
        }
    }

    private var summary: String {
        let parts = [TripText.current.distance(offer.route.distance).text, offer.route.hasTolls ? String(localized: "Toll") : nil]
        return parts.compactMap { $0 }.joined(separator: ", ")
    }

    private func row(_ title: LocalizedStringKey, _ detail: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title).font(.button).foregroundStyle(Color.ink)
            Text(verbatim: detail).font(.detail).foregroundStyle(Color.inkSecondary)
        }
        .lineLimit(1)
        .accessibilityElement(children: .combine)
    }
}

private struct AlertCard: View {
    let alert: RoadAlert
    let call: NavigationSession.Call
    let session: NavigationSession

    var body: some View {
        VStack(spacing: 16) {
            HStack(alignment: .center, spacing: 14) {
                Image(systemName: alert.kind.symbol)
                    .font(.system(size: 24, weight: .semibold)).foregroundStyle(.white)
                    .frame(width: 58, height: 58).background(alert.kind.color, in: .circle)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 1) {
                    Text(verbatim: [alert.kind.title, session.alertDistance?.text].compactMap { $0 }.joined(separator: ", "))
                        .font(.system(.title2, weight: .bold)).monospacedDigit().foregroundStyle(Color.ink)
                        .contentTransition(.numericText())
                        .lineLimit(1).minimumScaleFactor(0.7)
                    Text(verbatim: detail).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(2)
                }
                Spacer(minLength: 0)
                CardClose { session.declineCall() }
            }
            .animation(.value, value: session.alertDistance)
            HStack(spacing: 10) {
                if alert.isMine {
                    Button("It's gone") { session.clearAlert(alert) }.buttonStyle(SecondaryButtonStyle())
                } else if alert.kind.canBeAvoided {
                    Button("Keep going") { session.declineCall() }.buttonStyle(SecondaryButtonStyle())
                }
                if alert.kind.canBeAvoided {
                    DrainingButton(title: session.isSearchingDetour ? "Looking…" : "Find another way", call: call) { session.findDetour(around: alert) }
                        .disabled(session.isSearchingDetour)
                        .accessibilityIdentifier("detour")
                } else {
                    DrainingButton(title: "OK", call: call) { session.declineCall() }
                }
            }
        }
    }

    private var detail: String {
        let delay = alert.delay.flatMap { $0 >= 60 ? String(localized: "\(TripText.current.durationText($0)) delay") : nil }
        let parts = [alert.isMine ? String(localized: "You marked this") : alert.detail, delay].compactMap { $0 }.filter { $0 != alert.kind.title }
        if !parts.isEmpty { return parts.joined(separator: ", ") }
        return alert.kind == .camera ? String(localized: "Check your speed") : String(localized: "Ahead on your route")
    }
}

/// Kalan süreyi dolgusuyla gösteren ana düğme
private struct DrainingButton: View {
    let title: LocalizedStringKey
    let call: NavigationSession.Call
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.button)
                .foregroundStyle(Color.onAction)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .frame(maxWidth: .infinity, minHeight: 56)
                .background {
                    TimelineView(.animation) { time in
                        GeometryReader { area in
                            let left = 1 - min(1, time.date.timeIntervalSince(call.start) / call.duration)
                            Color.action.opacity(0.62)
                                .overlay(alignment: .leading) { Color.action.frame(width: area.size.width * left) }
                        }
                    }
                }
                .clipShape(.rect(cornerRadius: Metrics.controlRadius, style: .continuous))
        }
        .buttonStyle(RowButtonStyle())
    }
}

private struct CardClose: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "xmark").font(.system(size: 15, weight: .bold)).foregroundStyle(Color.ink)
                .frame(width: 44, height: 44)
                .background(Color.surfaceRaised, in: .rect(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel("Close")
    }
}

private struct Chip: ViewModifier {
    let fill: Color

    func body(content: Content) -> some View {
        content
            .font(.system(.subheadline, weight: .semibold))
            .lineLimit(1)
            .padding(.horizontal, 12)
            .frame(minHeight: 34)
            .background(fill, in: .rect(cornerRadius: 8, style: .continuous))
    }
}
