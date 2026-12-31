import EnlemCore
import SwiftUI

/// Rota seçimi: nereden nereye, seçenekler, çıkış saati ve başlat.
struct RoutePanel: View {
    let planner: RoutePlanner
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(spacing: 18) {
                    endpoints
                    RevealedByPanel {
                        VStack(spacing: 18) {
                            modes
                            content
                        }
                    }
                }
                .padding(.horizontal, Metrics.edge)
                .padding(.top, 22)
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
        HStack(alignment: .center, spacing: 14) {
            VStack(spacing: 5) {
                Circle().strokeBorder(Color.ink, lineWidth: 3).frame(width: 12, height: 12)
                Rectangle().fill(Color.inkTertiary).frame(width: 2, height: 22)
                RoundedRectangle(cornerRadius: 2.5).fill(Color.ink).frame(width: 12, height: 12)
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
            CloseButton { model.back() }
        }
    }

    private var modes: some View {
        HStack(spacing: 6) {
            ForEach(TravelMode.allCases, id: \.self) { mode in
                let isSelected = planner.mode == mode
                Button { planner.setMode(mode) } label: {
                    Image(systemName: mode.symbol)
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(isSelected ? Color.onAction : Color.ink)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(isSelected ? Color.action : .clear, in: .rect(cornerRadius: 11, style: .continuous))
                        .contentShape(.rect)
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityLabel(mode.title)
                .accessibilityAddTraits(isSelected ? .isSelected : [])
            }
        }
        .padding(4)
        .background(Color.surfaceRaised, in: .rect(cornerRadius: 15, style: .continuous))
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
                ForEach(planner.routes) { route in
                    RouteOption(
                        route: route, estimate: planner.estimate(for: route),
                        isSelected: route.id == planner.selectedID, isFastest: route.id == planner.routes.first?.id
                    ) { planner.select(route.id) }
                }
            }
            .sensoryFeedback(.selection, trigger: planner.selectedID)
            if let plan = planner.departures {
                DepartureChart(plan: plan).transition(.opacity)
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
                    .foregroundStyle(Color.ink)
                    .frame(width: 56, height: 56)
                    .background(Color.surfaceRaised, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityLabel("Preview the route")
            .accessibilityIdentifier("preview")

            // Başka bir yerden başlayan rota yalnızca izlenebilir.
            Button(planner.origin == nil ? "Start" : "Preview the route") {
                model.startNavigation(preview: planner.origin != nil)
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

/// Tek rota seçeneği. Seçili olan kenar çizgisiyle belirir.
private struct RouteOption: View {
    let route: Route
    let estimate: TravelEstimate?
    let isSelected: Bool
    let isFastest: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 5) {
                    MeasureText(parts: TripText.current.duration(route.travelTime))
                        .foregroundStyle(Color.ink)
                    if let estimate {
                        TrafficTag(estimate: estimate)
                    } else {
                        Text(route.name).font(.note).foregroundStyle(Color.inkSecondary).lineLimit(1)
                    }
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 5) {
                    Text(TripText.clock(.now.addingTimeInterval(route.travelTime)))
                        .font(.figure)
                        .foregroundStyle(Color.ink)
                    HStack(spacing: 6) {
                        if route.hasTolls { Text("Toll").foregroundStyle(Color.ink) }
                        Text(TripText.current.distance(route.distance).text).foregroundStyle(Color.inkSecondary)
                    }
                    .font(.note)
                    .monospacedDigit()
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 14)
            .background(Color.surfaceRaised, in: .rect(cornerRadius: Metrics.cardRadius, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                    .strokeBorder(isSelected ? Color.ink : .clear, lineWidth: 2)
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
