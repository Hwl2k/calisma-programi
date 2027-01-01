import EnlemCore
import SwiftUI

/// Açılış paneli: arama, Ev ve İş'e canlı süre, son gidilenler, yakındaki yerler.
struct HomePanel: View {
    @Environment(AppModel.self) private var model
    @State private var showsSettings = false

    var body: some View {
        ScrollView {
            VStack(spacing: 28) {
                VStack(spacing: 12) {
                    searchField
                    if model.location.isAuthorized {
                        shortcuts
                    } else {
                        LocationCard()
                    }
                }
                RevealedByPanel {
                    VStack(spacing: 28) {
                        nearby
                        if !favorites.isEmpty { section("Favorites", favorites, symbol: "star.fill") }
                        if !model.library.library.recents.isEmpty { recents }
                        if !model.trips.log.trips.isEmpty { TripHistory() }
                    }
                }
            }
            .padding(.horizontal, Metrics.edge)
            .padding(.top, 22)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .sheet(isPresented: $showsSettings) { SettingsView().environment(model) }
    }

    private var favorites: [Place] { model.library.library.favorites }

    private var searchField: some View {
        HStack(spacing: 0) {
            Button { model.openSearch() } label: {
                HStack(spacing: 12) {
                    Image(systemName: "magnifyingglass").font(.system(size: 19, weight: .bold)).foregroundStyle(Color.action)
                    Text("Where to?").font(.heading).foregroundStyle(Color.ink)
                    Spacer()
                }
                .padding(.leading, 20)
                .frame(minHeight: 60)
                .contentShape(.rect)
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityIdentifier("search")

            Button { showsSettings = true } label: {
                Image(systemName: "gearshape.fill")
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Color.inkSecondary)
                    .frame(width: 42, height: 42)
                    .background(Color.surface, in: .circle)
                    .padding(9)
                    .contentShape(.rect)
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityLabel("Settings")
            .accessibilityIdentifier("settings")
        }
        .fixedSize(horizontal: false, vertical: true)
        .background(Color.surfaceRaised, in: .rect(cornerRadius: 16, style: .continuous))
    }

    private var shortcuts: some View {
        HStack(spacing: 12) {
            ForEach(PlaceLibrary.Shortcut.allCases, id: \.self) { ShortcutCard(shortcut: $0) }
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private var recents: some View {
        VStack(spacing: 6) {
            HStack {
                SectionTitle("Recent")
                Button { model.library.edit { $0.clearRecents() } } label: {
                    Text("Clear")
                        .font(.note)
                        .foregroundStyle(Color.inkSecondary)
                        .padding(.vertical, 12)
                        .padding(.leading, 20)
                        .contentShape(.rect)
                }
                .buttonStyle(RowButtonStyle())
            }
            ForEach(model.library.library.recents.prefix(8)) { place in
                Button { model.show(place) } label: {
                    PlaceRow(symbol: "clock.arrow.circlepath", tone: .neutral, title: place.name, subtitle: place.address, trailing: distance(to: place))
                }
                .buttonStyle(RowButtonStyle())
            }
        }
    }

    private func section(_ title: LocalizedStringKey, _ places: [Place], symbol: String) -> some View {
        VStack(spacing: 6) {
            SectionTitle(title)
            ForEach(places) { place in
                Button { model.show(place) } label: {
                    PlaceRow(symbol: symbol, title: place.name, subtitle: place.address, trailing: distance(to: place))
                }
                .buttonStyle(RowButtonStyle())
            }
        }
    }

    private func distance(to place: Place) -> String? {
        model.location.place.map { TripText.current.distance($0.distance(to: place.coordinate)).text }
    }

    private var nearby: some View {
        VStack(spacing: 14) {
            SectionTitle("Nearby")
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 5), spacing: 16) {
                ForEach(PlaceCategory.allCases, id: \.self) { category in
                    Button { model.pick(category) } label: {
                        VStack(spacing: 8) {
                            SymbolTile(symbol: category.symbol, tone: category.tone, size: 54)
                            Text(category.title)
                                .font(.note)
                                .foregroundStyle(Color.inkSecondary)
                                .lineLimit(1)
                                .minimumScaleFactor(0.6)
                        }
                    }
                    .buttonStyle(RowButtonStyle())
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}

/// Ev ya da İş: süre ve trafiğin eklediği dakika
struct ShortcutCard: View {
    let shortcut: PlaceLibrary.Shortcut
    @Environment(AppModel.self) private var model

    var body: some View {
        let place = model.library.library[shortcut]
        Button {
            if let place { model.planRoute(to: place) } else { model.openSearch(.shortcut(shortcut)) }
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 9) {
                    if shortcut == .home {
                        SymbolTile(symbol: "house.fill", tone: .green, size: 30)
                    } else {
                        SymbolTile(symbol: "briefcase.fill", tone: .blue, size: 30)
                    }
                    Text(shortcut == .home ? "Home" : "Work")
                        .font(.system(.subheadline, weight: .semibold))
                        .foregroundStyle(Color.inkSecondary)
                }
                Spacer(minLength: 0)
                content(for: place)
            }
            .padding(14)
            .frame(maxWidth: .infinity, minHeight: 94, maxHeight: .infinity, alignment: .leading)
            .card()
        }
        .buttonStyle(RowButtonStyle())
        .contextMenu {
            if place != nil {
                Button("Change", systemImage: "pencil") { model.openSearch(.shortcut(shortcut)) }
                Button("Remove", systemImage: "trash", role: .destructive) {
                    model.library.edit { $0.set(nil, as: shortcut) }
                }
            }
        }
        .accessibilityIdentifier(shortcut == .home ? "home" : "work")
    }

    @ViewBuilder
    private func content(for place: Place?) -> some View {
        if place == nil {
            Text("Add").font(.figure).foregroundStyle(Color.actionInk)
        } else {
            switch model.commute.status[shortcut] {
            case let .estimate(estimate):
                HStack(alignment: .lastTextBaseline) {
                    MeasureText(
                        parts: TripText.current.duration(estimate.travelTime), font: .heading.monospacedDigit(),
                        unitFont: .system(.footnote, weight: .bold)
                    )
                    .foregroundStyle(Color.ink)
                    Spacer(minLength: 4)
                    if let level = estimate.level, let delay = estimate.delay {
                        HStack(spacing: 5) {
                            TrafficBars(level: level)
                            if level == .flowing { Text(verbatim: String(localized: "traffic.clear", defaultValue: "Clear")) } else { Text("+\(TripText.minutes(delay)) min") }
                        }
                        .font(.note).monospacedDigit().foregroundStyle(Color.inkSecondary)
                        .lineLimit(1).minimumScaleFactor(0.6)
                    }
                }
                .animation(.value, value: estimate)
            case .here:
                Text("You're here").font(.row).foregroundStyle(Color.ink)
            case nil:
                Capsule().fill(Color.surfacePressed).frame(width: 64, height: 18)
                    .accessibilityLabel("Loading")
            }
        }
    }
}

/// Konum izni istemeden önce ne işe yaradığını anlatır; düğme doğrudan sistem sorusunu açar.
struct LocationCard: View {
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL

    var body: some View {
        let isDenied = model.location.access == .denied
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Text(isDenied ? "Location is off" : "See the traffic around you")
                    .font(.row)
                    .foregroundStyle(Color.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                Text("Used only for the map and directions.").font(.note).foregroundStyle(Color.inkSecondary).lineLimit(2)
            }
            Spacer(minLength: 4)
            Button(isDenied ? "Settings" : "Continue") {
                if isDenied, let url = URL(string: UIApplication.openSettingsURLString) {
                    openURL(url)
                } else {
                    model.location.requestAccess()
                }
            }
            .buttonStyle(CompactButtonStyle())
            .accessibilityIdentifier("location-continue")
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .frame(minHeight: 94)
        .card()
    }
}
