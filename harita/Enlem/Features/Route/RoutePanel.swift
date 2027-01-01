import EnlemCore
import SwiftUI

/// Yola çıkma: nasıl gidileceği, yollar ya da seferler ve kaydırarak başlatma.
struct RoutePanel: View {
    let planner: RoutePlanner
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(spacing: 0) {
            // Kaydırılan listenin dışında durur: liste nerede olursa olsun panel buradan tutulup indirilir.
            header
                .padding(.horizontal, Metrics.edge)
                .padding(.top, 24)
                .padding(.bottom, 12)
            modes
                .padding(.horizontal, Metrics.edge)
                .padding(.bottom, 12)
            ScrollView {
                RevealedByPanel { content }
                    .padding(.horizontal, Metrics.edge)
                    .padding(.bottom, 16)
            }
            .scrollIndicators(.hidden)

            if planner.phase == .ready { actions }
        }
        .animation(.panel, value: planner.phase)
        .animation(.panel, value: planner.departures)
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(planner.destination.name)
                .font(.heading)
                .foregroundStyle(Color.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .accessibilityAddTraits(.isHeader)
            Button { model.openSearch(.origin) } label: {
                HStack(spacing: 5) {
                    Text("From \(planner.origin?.name ?? String(localized: "My location"))").lineLimit(1)
                    Image(systemName: "chevron.down").font(.system(size: 10, weight: .bold))
                }
                .font(.detail)
                .foregroundStyle(Color.inkSecondary)
                .frame(minHeight: 32)
                .contentShape(.rect)
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityIdentifier("origin")
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var modes: some View {
        HStack(spacing: 8) {
            ForEach(TravelMode.allCases, id: \.self) { mode in
                let isSelected = planner.mode == mode
                Button { planner.setMode(mode) } label: {
                    HStack(spacing: 6) {
                        Image(systemName: mode.symbol).font(.system(size: 15, weight: .semibold))
                        if let time = planner.times[mode] {
                            Text(verbatim: short(time)).font(.system(.subheadline, weight: .semibold)).monospacedDigit()
                        }
                    }
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .foregroundStyle(isSelected ? Color.onAction : Color.ink)
                    .padding(.horizontal, 8)
                    .frame(maxWidth: .infinity, minHeight: 46)
                    .background(isSelected ? Color.action : Color.surfaceRaised, in: .capsule)
                    .contentShape(.capsule)
                }
                .buttonStyle(RowButtonStyle())
                .accessibilityLabel(mode.title)
                .accessibilityValue(planner.times[mode].map { TripText.current.durationText($0) } ?? "")
                .accessibilityAddTraits(isSelected ? .isSelected : [])
                .accessibilityIdentifier("mode-\(mode.rawValue)")
            }
        }
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .animation(.value, value: planner.times)
        .sensoryFeedback(.selection, trigger: planner.mode)
    }

    /// Düğmeye sığan süre: bir saati geçince yalnızca saat
    private func short(_ time: TimeInterval) -> String {
        time < 3600 ? TripText.current.durationText(time) : TripText.current.durationText((time / 3600).rounded() * 3600)
    }

    // MARK: Sonuç

    @ViewBuilder
    private var content: some View {
        switch planner.phase {
        case .loading:
            VStack(spacing: 10) {
                ForEach(0..<2, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: Metrics.controlRadius, style: .continuous)
                        .fill(Color.surfaceRaised)
                        .frame(height: 76)
                }
            }
            .accessibilityLabel("Finding routes")
        case .ready:
            VStack(spacing: 4) {
                if planner.mode == .transit {
                    ForEach(Array(planner.plans.enumerated()), id: \.element.id) { index, plan in
                        TransitOption(plan: plan, isSelected: plan.id == planner.selectedPlanID) { planner.selectPlan(plan.id) }
                            .accessibilityIdentifier("plan-\(index)")
                            .rises(index)
                    }
                } else {
                    ForEach(Array(planner.routes.enumerated()), id: \.element.id) { index, route in
                        RouteOption(
                            route: route, estimate: planner.estimate(for: route), isSelected: route.id == planner.selectedID,
                            isFastest: index == 0, hasRivals: planner.routes.count > 1
                        ) { planner.select(route.id) }
                            .rises(index)
                    }
                }
            }
            .sensoryFeedback(.selection, trigger: planner.selectedID)
            .sensoryFeedback(.selection, trigger: planner.selectedPlanID)
            if let plan = planner.departures {
                DepartureChart(plan: plan).rises(1).padding(.top, 12)
            } else if planner.isPlanningDepartures {
                RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                    .fill(Color.surfaceRaised)
                    .frame(height: 190)
                    .padding(.top, 12)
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

    @ViewBuilder
    private var actions: some View {
        Group {
            if planner.mode == .transit {
                Button("Start") { model.startTransit() }
                    .buttonStyle(PrimaryButtonStyle())
                    .accessibilityIdentifier("start")
            } else if planner.origin != nil {
                // Başka bir yerden başlayan rota yalnızca izlenebilir.
                Button("Preview the route") { model.startNavigation(preview: true) }
                    .buttonStyle(PrimaryButtonStyle())
                    .accessibilityIdentifier("preview")
            } else {
                HStack(spacing: 10) {
                    SlideButton(title: "Slide to start") { model.startNavigation(preview: false) }
                        .accessibilityIdentifier("start")
                    Button { model.startNavigation(preview: true) } label: {
                        Image(systemName: "play.fill")
                            .font(.system(size: 17, weight: .bold))
                            .foregroundStyle(Color.ink)
                            .frame(width: 60, height: 60)
                            .background(Color.surfaceRaised, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
                    }
                    .buttonStyle(RowButtonStyle())
                    .accessibilityLabel("Preview the route")
                    .accessibilityIdentifier("preview")
                }
            }
        }
        .padding(.horizontal, Metrics.edge)
        .padding(.top, 10)
        .padding(.bottom, 8)
        .background(Color.surface)
    }
}

/// Tek rota seçeneği. Seçili olan çerçevelidir.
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
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: TripText.current.durationText(route.travelTime))
                        .font(.system(.title3, weight: .bold)).monospacedDigit().foregroundStyle(Color.ink)
                    HStack(spacing: 6) {
                        if let estimate, let level = estimate.level { TrafficBars(level: level) }
                        Text(verbatim: detail)
                    }
                    .font(.detail)
                    .foregroundStyle(Color.inkSecondary)
                    .lineLimit(1)
                }
                Spacer(minLength: 8)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(verbatim: TripText.clock(.now.addingTimeInterval(route.travelTime))).font(.figure).foregroundStyle(Color.ink)
                    Text(verbatim: TripText.current.distance(route.distance).text).font(.detail).monospacedDigit().foregroundStyle(Color.inkSecondary)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .contentShape(.rect)
            .modifier(SelectionFrame(isSelected: isSelected))
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
        .accessibilityIdentifier(isFastest ? "route-fastest" : "route-alternative")
    }

    /// "En hızlı, 10 dk trafik" ya da "Çevre Yolu, ücretli"
    private var detail: String {
        var parts: [String] = []
        if isFastest, hasRivals { parts.append(String(localized: "Fastest")) } else if !route.name.isEmpty { parts.append(route.name) }
        if let estimate, let level = estimate.level, let delay = estimate.delay {
            parts.append(level == .flowing ? String(localized: "Clear roads") : String(localized: "+\(TripText.minutes(delay)) min traffic"))
        }
        if route.hasTolls { parts.append(String(localized: "Toll")) }
        return parts.joined(separator: ", ")
    }
}

extension TravelMode {
    var symbol: String {
        switch self {
        case .driving: "car.fill"
        case .transit: "tram.fill"
        case .walking: "figure.walk"
        case .cycling: "bicycle"
        }
    }

    var title: LocalizedStringKey {
        switch self {
        case .driving: "Drive"
        case .transit: "Transit"
        case .walking: "Walk"
        case .cycling: "Cycle"
        }
    }
}
