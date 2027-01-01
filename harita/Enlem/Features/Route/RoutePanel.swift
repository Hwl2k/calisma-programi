import EnlemCore
import SwiftUI

/// Rota seçimi: nereden nereye, seçenekler, çıkış saati ve başlat.
struct RoutePanel: View {
    let planner: RoutePlanner
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(spacing: 0) {
            // Kaydırılan listenin dışında durur: liste nerede olursa olsun panel buradan tutulup indirilir.
            endpoints
                .padding(.horizontal, Metrics.edge)
                .padding(.top, 22)
                .padding(.bottom, 14)
            ScrollView {
                RevealedByPanel {
                    VStack(spacing: 14) {
                        modes
                        content
                    }
                }
                .padding(.horizontal, Metrics.edge)
                .padding(.bottom, 16)
            }
            .scrollIndicators(.hidden)

            if planner.phase == .ready { actions }
        }
        .animation(.panel, value: planner.phase)
        .animation(.panel, value: planner.departures)
    }

    // MARK: Nereden – nereye

    private var endpoints: some View {
        HStack(alignment: .top, spacing: 10) {
            HStack(alignment: .center, spacing: 14) {
                VStack(spacing: 5) {
                    Circle().strokeBorder(Color.routeLine, lineWidth: 4).frame(width: 14, height: 14)
                    ForEach(0..<3, id: \.self) { _ in Circle().fill(Color.inkTertiary.opacity(0.6)).frame(width: 3, height: 3) }
                    Image(systemName: "mappin.circle.fill").font(.system(size: 16, weight: .semibold)).foregroundStyle(Color.action)
                }
                .accessibilityHidden(true)

                VStack(alignment: .leading, spacing: 0) {
                    Button { model.openSearch(.origin) } label: {
                        Text(planner.origin?.name ?? String(localized: "My location"))
                            .font(.body)
                            .foregroundStyle(Color.inkSecondary)
                            .lineLimit(1)
                            .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
                            .contentShape(.rect)
                    }
                    .buttonStyle(RowButtonStyle())
                    .accessibilityLabel("From \(planner.origin?.name ?? String(localized: "My location"))")
                    .accessibilityIdentifier("origin")
                    Divider().overlay(Color.hairline)
                    Text(planner.destination.name)
                        .font(.row)
                        .foregroundStyle(Color.ink)
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
                        .accessibilityLabel("To \(planner.destination.name)")
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 4)
            .card()
            CloseButton { model.back() }
        }
    }

    private var modes: some View {
        HStack(spacing: 4) {
            ForEach(TravelMode.allCases, id: \.self) { mode in
                let isSelected = planner.mode == mode
                Button { planner.setMode(mode) } label: {
                    HStack(spacing: 7) {
                        Image(systemName: mode.symbol).font(.system(size: 15, weight: .semibold))
                        Text(mode.title).font(.system(.subheadline, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
                    }
                    .foregroundStyle(isSelected ? Color.actionInk : Color.inkSecondary)
                    .padding(.horizontal, 6)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .background(isSelected ? Color.actionSoft : .clear, in: .capsule)
                    .contentShape(.capsule)
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityLabel(mode.title)
                .accessibilityAddTraits(isSelected ? .isSelected : [])
            }
        }
        .padding(4)
        .background(Color.surfaceRaised, in: .rect(cornerRadius: 16, style: .continuous))
        .sensoryFeedback(.selection, trigger: planner.mode)
    }

    // MARK: Sonuç

    @ViewBuilder
    private var content: some View {
        switch planner.phase {
        case .loading:
            VStack(spacing: 10) {
                ForEach(0..<2, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                        .fill(Color.surfaceRaised)
                        .frame(height: 92)
                }
            }
            .accessibilityLabel("Finding routes")
        case .ready:
            VStack(spacing: 10) {
                ForEach(Array(planner.routes.enumerated()), id: \.element.id) { index, route in
                    RouteOption(
                        route: route, estimate: planner.estimate(for: route), isSelected: route.id == planner.selectedID,
                        isFastest: route.id == planner.routes.first?.id, hasRivals: planner.routes.count > 1
                    ) { planner.select(route.id) }
                        .rises(index)
                }
            }
            .sensoryFeedback(.selection, trigger: planner.selectedID)
            if let plan = planner.departures {
                DepartureChart(plan: plan).rises(1)
            } else if planner.isPlanningDepartures {
                RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                    .fill(Color.surfaceRaised)
                    .frame(height: 190)
                    .accessibilityLabel("Comparing departure times")
            }
        case .needsOrigin:
            message(Text("Where are you starting from?"), Text("Turn on location or choose a starting point.")) {
                Button("Choose starting point") { model.openSearch(.origin) }.buttonStyle(SecondaryButtonStyle())
            }
        case let .failed(reason):
            message(Text("No route"), Text(verbatim: reason)) {
                Button("Try again") { planner.load() }.buttonStyle(SecondaryButtonStyle())
            }
        }
    }

    private func message(_ title: Text, _ detail: Text, @ViewBuilder action: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            title.font(.row).foregroundStyle(Color.ink)
            detail.font(.detail).foregroundStyle(Color.inkSecondary)
            action().padding(.top, 10)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 6)
    }

    private var actions: some View {
        HStack(spacing: 10) {
            Button { model.startNavigation(preview: true) } label: {
                Image(systemName: "play.fill")
                    .font(.system(size: 17, weight: .bold))
                    .foregroundStyle(Color.actionInk)
                    .frame(width: 56, height: 56)
                    .background(Color.actionSoft, in: .circle)
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityLabel("Preview the route")
            .accessibilityIdentifier("preview")

            // Başka bir yerden başlayan rota yalnızca izlenebilir.
            Button { model.startNavigation(preview: planner.origin != nil) } label: {
                Label(planner.origin == nil ? "Start" : "Preview the route", systemImage: "location.north.fill")
            }
            .buttonStyle(PrimaryButtonStyle())
            .accessibilityIdentifier("start")
        }
        .padding(.horizontal, Metrics.edge)
        .padding(.top, 10)
        .padding(.bottom, 8)
        .background(Color.surface)
        .overlay(alignment: .top) { Rectangle().fill(Color.hairline).frame(height: 1) }
    }
}

/// Tek rota seçeneği. Seçili olan, haritadaki çizgisiyle aynı mavidedir.
private struct RouteOption: View {
    let route: Route
    let estimate: TravelEstimate?
    let isSelected: Bool
    let isFastest: Bool
    let hasRivals: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 6) {
                    MeasureText(parts: TripText.current.duration(route.travelTime))
                        .foregroundStyle(Color.ink)
                    HStack(spacing: 6) {
                        if isFastest, hasRivals { Text("Fastest").modifier(Pill(color: .inkSecondary)) }
                        if let estimate {
                            TrafficTag(estimate: estimate)
                        } else {
                            Text(route.name).font(.note).foregroundStyle(Color.inkSecondary).lineLimit(1)
                        }
                    }
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 7) {
                    HStack(alignment: .firstTextBaseline, spacing: 4) {
                        Text(TripText.clock(.now.addingTimeInterval(route.travelTime))).font(.figure).foregroundStyle(Color.ink)
                        Text("arrival").font(.note).foregroundStyle(Color.inkSecondary)
                    }
                    HStack(spacing: 6) {
                        if route.hasTolls { Text("Toll").foregroundStyle(Color.ink) }
                        Text(TripText.current.distance(route.distance).text).foregroundStyle(Color.inkSecondary)
                    }
                    .font(.note)
                    .monospacedDigit()
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .background(isSelected ? Color.routeSoft : Color.surfaceRaised, in: .rect(cornerRadius: Metrics.cardRadius, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                    .strokeBorder(isSelected ? Color.routeLine : .clear, lineWidth: 2)
            }
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
        .accessibilityIdentifier(isFastest ? "route-fastest" : "route-alternative")
    }
}

extension TravelMode {
    var symbol: String {
        switch self {
        case .driving: "car.fill"
        case .walking: "figure.walk"
        case .cycling: "bicycle"
        }
    }

    var title: LocalizedStringKey {
        switch self {
        case .driving: "Drive"
        case .walking: "Walk"
        case .cycling: "Cycle"
        }
    }
}
