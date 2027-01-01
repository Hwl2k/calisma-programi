import EnlemCore
import SwiftUI

/// Sürüş sırasında alt panel: ince bilgi çubuğu; gelen çağrıda yarım ekran kart; açılınca ayarlar, adımlar ya da bildirim.
struct NavigationPanel: View {
    let session: NavigationSession
    @Environment(AppModel.self) private var model

    var body: some View {
        if let call = session.call {
            CallCard(call: call, session: session)
                .fixedSize(horizontal: false, vertical: true)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { model.panel.fitCard($0) }
                .transition(.opacity.combined(with: .offset(y: 30)))
                .id(call.start)
                .frame(minHeight: 0, maxHeight: .infinity, alignment: .top)
        } else {
            VStack(spacing: 0) {
                // Kapalı panel dar olsa da yazı küçülmez.
                Group { if session.hasArrived { arrival } else { bar } }
                    .fixedSize(horizontal: false, vertical: true)
                RevealedByPanel {
                    switch session.page {
                    case .options: options
                    case .steps: steps
                    case .report: ReportPage(session: session)
                    }
                }
            }
            // Kapalıyken alttan taşar; içerik hep üst kenardan başlar.
            .frame(minHeight: 0, maxHeight: .infinity, alignment: .top)
        }
    }

    // MARK: Bilgi çubuğu

    private var bar: some View {
        HStack(spacing: 8) {
            side("slider.horizontal.3", "Trip options", .options).accessibilityIdentifier("options")
            VStack(spacing: 1) {
                HStack(spacing: 10) {
                    Text(verbatim: session.remainingTime.map(\.text).joined(separator: " "))
                    Image(systemName: session.route.mode.symbol)
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 28, height: 28)
                        .background(Color.mode, in: .circle)
                    Text(verbatim: session.remaining.text)
                }
                .font(.system(.title3, weight: .bold))
                .monospacedDigit()
                .foregroundStyle(Color.ink)
                Text(verbatim: detail)
                    .font(.detail)
                    .monospacedDigit()
                    .foregroundStyle(Color.inkSecondary)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
            .frame(maxWidth: .infinity)
            .accessibilityElement(children: .combine)
            side("list.bullet", "All turns", .steps).accessibilityIdentifier("steps")
        }
        .padding(.horizontal, 12)
        .padding(.top, 20)
        .padding(.bottom, 12)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .animation(.value, value: session.remaining)
    }

    private var detail: String {
        let arrival = String(localized: "\(TripText.clock(session.arrival)) arrival")
        if let steps = session.stepsLeft { return steps + ", " + arrival }
        return arrival + ", " + session.destination.name
    }

    private func side(_ symbol: String, _ label: LocalizedStringKey, _ page: NavigationSession.Page) -> some View {
        Button {
            if model.panel.drive == .page, session.page == page { model.panel.setDrive(.bar) } else { session.open(page) }
        } label: {
            Image(systemName: symbol)
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(Color.ink)
                .frame(width: 52, height: 52)
                .contentShape(.rect)
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel(label)
    }

    private var arrival: some View {
        HStack(spacing: 14) {
            Image(systemName: "checkmark").font(.system(size: 19, weight: .bold)).foregroundStyle(Color.onAction)
                .frame(width: 48, height: 48).background(Color.action, in: .circle)
                .accessibilityHidden(true)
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
        .padding(.top, 24)
        .padding(.bottom, 12)
    }

    // MARK: Yolculuk ayarları

    private var options: some View {
        VStack(spacing: 14) {
            HStack(spacing: 10) {
                tile(session.isMuted ? "speaker.slash.fill" : "speaker.wave.2.fill", session.isMuted ? "Voice off" : "Voice on") {
                    session.isMuted.toggle()
                }
                tile("point.topleft.down.to.point.bottomright.curvepath", "Route overview") {
                    session.showOverview()
                    model.panel.setDrive(.bar)
                }
                tile("exclamationmark.bubble.fill", "Report") { session.open(.report) }
            }
            Spacer(minLength: 0)
            Button(session.isPreview ? "Close the preview" : "End the trip") { model.endNavigation() }
                .buttonStyle(PrimaryButtonStyle(fill: .alertRed, ink: .white))
                .accessibilityIdentifier("end")
        }
        .padding(.horizontal, Metrics.edge)
        .padding(.top, 8)
        .padding(.bottom, 12)
        .frame(maxHeight: 250)
    }

    private func tile(_ symbol: String, _ title: LocalizedStringKey, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 10) {
                Image(systemName: symbol).font(.system(size: 22, weight: .semibold)).contentTransition(.symbolEffect(.replace)).frame(height: 28)
                Text(title).font(.system(.footnote, weight: .semibold)).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8)
            }
            .foregroundStyle(Color.ink)
            .frame(maxWidth: .infinity, minHeight: 104)
            .card()
        }
        .buttonStyle(RowButtonStyle())
    }

    private var steps: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                ForEach(Array(session.route.steps.enumerated().dropFirst(session.stepIndex)), id: \.offset) { index, step in
                    HStack(spacing: 16) {
                        ManeuverGlyph(maneuver: step.maneuver, size: 28).foregroundStyle(Color.ink)
                        let sign = SignText(step.instruction)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(verbatim: sign.primary).font(.button).foregroundStyle(Color.ink)
                            if let toward = sign.toward { Text(verbatim: toward).font(.detail).foregroundStyle(Color.inkSecondary) }
                        }
                        .lineLimit(2)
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

/// "Yolda ne var?": dokunulan şey bulunduğumuz yere işaretlenir.
private struct ReportPage: View {
    let session: NavigationSession

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("What's on the road?").font(.heading).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
            Text("Tap to mark it on your map").font(.detail).foregroundStyle(Color.inkSecondary)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 16) {
                ForEach(Array(RoadAlert.Kind.reportable.enumerated()), id: \.element) { index, kind in
                    Button { session.report(kind) } label: {
                        VStack(spacing: 8) {
                            Image(systemName: kind.symbol)
                                .font(.system(size: 27, weight: .semibold))
                                .foregroundStyle(.white)
                                .frame(width: 72, height: 72)
                                .background(kind.color, in: .circle)
                            Text(verbatim: kind.title).font(.system(.subheadline, weight: .semibold)).foregroundStyle(Color.ink)
                                .lineLimit(1).minimumScaleFactor(0.7)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(RowButtonStyle())
                    .accessibilityElement(children: .combine)
                    .accessibilityIdentifier("report-\(kind.rawValue)")
                    .rises(index)
                }
            }
            .padding(.top, 16)
        }
        .padding(.horizontal, Metrics.edge)
        .padding(.top, 6)
    }
}
