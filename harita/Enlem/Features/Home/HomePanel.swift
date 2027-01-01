import EnlemCore
import SwiftUI

/// Açılış paneli: arama, Ev, İş ve park yeri; yukarı çekince son gidilenler, yakındaki yerler.
struct HomePanel: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        ScrollView {
            VStack(spacing: 24) {
                VStack(spacing: 10) {
                    title
                    searchField
                    if model.location.isAuthorized {
                        VStack(spacing: 0) {
                            ForEach(PlaceLibrary.Shortcut.allCases, id: \.self) { ShortcutRow(shortcut: $0) }
                            ParkedRow()
                        }
                    } else {
                        LocationCard().padding(.top, 6)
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
            .padding(.top, 24)
            .padding(.bottom, 24)
        }
        .scrollIndicators(.hidden)
        .sheet(isPresented: $model.showsSettings) { SettingsView().environment(model) }
    }

    private var favorites: [Place] { model.library.library.favorites }

    private var title: some View {
        let name = model.preferences.callName
        return HStack {
            Text(name.isEmpty ? "Where are you going?" : "Where to, \(name)?")
                .font(.system(.title, weight: .bold))
                .foregroundStyle(Color.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .accessibilityAddTraits(.isHeader)
            Spacer(minLength: 4)
            Button { model.showsSettings = true } label: {
                Image(systemName: "slider.horizontal.3")
                    .font(.system(size: 19, weight: .semibold))
                    .foregroundStyle(Color.ink)
                    .frame(width: 44, height: 44)
                    .contentShape(.rect)
            }
            .buttonStyle(RowButtonStyle())
            .accessibilityLabel("Settings")
            .accessibilityIdentifier("settings")
        }
    }

    private var searchField: some View {
        Button { model.openSearch() } label: {
            HStack(spacing: 14) {
                Image(systemName: "magnifyingglass").font(.system(size: 18, weight: .semibold))
                Text("Search a place or address").font(.row)
                Spacer()
            }
            .foregroundStyle(Color.ink)
            .padding(.horizontal, 18)
            .frame(minHeight: 56)
            .background(Color.surfaceRaised, in: .rect(cornerRadius: Metrics.controlRadius, style: .continuous))
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityIdentifier("search")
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
                    PlaceRow(symbol: "clock.arrow.circlepath", title: place.name, subtitle: place.address, trailing: distance(to: place))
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
                            SymbolTile(symbol: category.symbol, size: 54)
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

/// Ev ya da İş: nerede ve şimdi kaç dakika
private struct ShortcutRow: View {
    let shortcut: PlaceLibrary.Shortcut
    @Environment(AppModel.self) private var model

    var body: some View {
        let place = model.library.library[shortcut]
        Button {
            if let place { model.planRoute(to: place) } else { model.openSearch(.shortcut(shortcut)) }
        } label: {
            HStack(spacing: 14) {
                SymbolTile(symbol: shortcut == .home ? "house.fill" : "briefcase.fill")
                VStack(alignment: .leading, spacing: 1) {
                    Text(shortcut == .home ? "Home" : "Work").font(.button).foregroundStyle(Color.ink)
                    Text(verbatim: place.map { $0.address.isEmpty ? $0.name : $0.line } ?? String(localized: "Tap to add"))
                        .font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1)
                }
                Spacer(minLength: 8)
                if place != nil { status } else { Image(systemName: "plus").font(.system(size: 15, weight: .bold)).foregroundStyle(Color.ink) }
            }
            .frame(minHeight: 60)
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
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier(shortcut == .home ? "home" : "work")
    }

    @ViewBuilder
    private var status: some View {
        switch model.commute.status[shortcut] {
        case let .estimate(estimate):
            HStack(spacing: 7) {
                if let level = estimate.level { TrafficBars(level: level) }
                Text(verbatim: TripText.current.durationText(estimate.travelTime))
                    .font(.button).monospacedDigit().foregroundStyle(Color.ink).contentTransition(.numericText())
            }
            .animation(.value, value: estimate)
        case .here:
            Text("You're here").font(.detail).foregroundStyle(Color.inkSecondary)
        case nil:
            Capsule().fill(Color.surfaceRaised).frame(width: 52, height: 16)
                .accessibilityLabel("Loading")
        }
    }
}

/// Arabanın bırakıldığı yer. Varınca kendiliğinden kaydedilir; istenirse elle de işaretlenir.
private struct ParkedRow: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let car = model.library.library.parked
        Button { if car == nil { model.parkHere() } else { model.walkToCar() } } label: {
            HStack(spacing: 14) {
                SymbolTile(symbol: "parkingsign")
                VStack(alignment: .leading, spacing: 1) {
                    Text("My car").font(.button).foregroundStyle(Color.ink)
                    Text(verbatim: car.map(\.name) ?? String(localized: "Tap to save where you parked"))
                        .font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1)
                }
                Spacer(minLength: 8)
                if let car, let here = model.location.place {
                    Text(verbatim: TripText.current.distance(here.distance(to: car.coordinate)).text)
                        .font(.button).monospacedDigit().foregroundStyle(Color.ink)
                }
            }
            .frame(minHeight: 60)
        }
        .buttonStyle(RowButtonStyle())
        .contextMenu {
            if car != nil {
                Button("I parked here", systemImage: "mappin") { model.parkHere() }
                Button("Remove", systemImage: "trash", role: .destructive) { model.library.edit { $0.park(nil) } }
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("car")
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
                Text(isDenied ? "Location is off" : "See where you are")
                    .font(.button)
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
