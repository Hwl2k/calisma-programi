import EnlemCore
import MapKit
import Observation
import SwiftUI

enum SearchPurpose: Hashable {
    case destination, origin
    case shortcut(PlaceLibrary.Shortcut)
}

struct SearchResults: Hashable {
    let title: String
    let places: [Place]
}

/// Uygulamanın akışı: hangi ekrandayız, haritada ne duruyor, geri gidince nereye dönülür.
@Observable
final class AppModel {
    enum Screen: Hashable {
        case home
        case search(SearchPurpose)
        case results(SearchResults)
        case place(Place)
        case route
        case navigation
        case summary(TripRecord)
    }

    let preferences = Preferences()
    let library = LibraryStore(file: AppModel.placesFile)
    let trips = TripStore(file: AppModel.placesFile.deletingPathExtension().appendingPathExtension("trips.json"))
    let location = LocationService()
    let search = PlaceSearch()
    let panel = PanelState()
    let commute: Commute
    @ObservationIgnored let map = MapController()
    @ObservationIgnored private let directions = DirectionsService()

    private(set) var screen = Screen.home
    private(set) var planner: RoutePlanner?
    private(set) var navigation: NavigationSession?
    private(set) var tracking = MKUserTrackingMode.none
    private(set) var isTilted = false
    private(set) var isSatellite = false
    /// Haritadan seçilen yer ya da arama yüklenirken
    private(set) var isLoading = false
    var notice: String?

    @ObservationIgnored private var history: [Screen] = []
    @ObservationIgnored private var loading: Task<Void, Never>?
    @ObservationIgnored private var hasCentered = false

    private static var placesFile: URL {
        #if DEBUG
        // Arayüz testleri hazır yerlerle başlar.
        if let path = ProcessInfo.processInfo.environment["PLACES"] { return URL(filePath: path) }
        #endif
        return .applicationSupportDirectory.appending(path: "places.json")
    }

    init() {
        commute = Commute(directions: directions)
        map.onGesture = { [weak self] in self?.navigation?.userMovedMap() }
        map.onTrackingChange = { [weak self] in self?.tracking = $0 }
        map.onSelectRoute = { [weak self] in self?.planner?.select($0) }
        map.onSelectPlace = { [weak self] in self?.show($0) }
        map.onSelectFeature = { [weak self] in self?.showFeature($0) }
        map.onLongPress = { [weak self] in self?.dropPin(at: $0) }
        location.onHeading = { [weak self] in self?.map.setUserHeading($0) }
        panel.onSettle = { [weak self] in self?.map.panelHeight = $0 }
        map.apply { $0.showsTraffic = preferences.showsTraffic }
        location.start()
    }

    // MARK: Konum

    /// İzin verilince harita bir kez kullanıcının çevresine gider.
    func centerOnUserOnce() {
        guard location.isAuthorized, !hasCentered, screen == .home else { return }
        hasCentered = true
        map.track(.follow)
    }

    /// Ana ekrandaki süreler tazelenir; konum bulunmadan açılmış rota da konum gelince hesaplanır.
    func locationDidChange() {
        if screen == .home { refreshCommute() }
        if screen == .route, let planner, planner.phase == .needsOrigin { planner.load() }
    }

    /// Konum düğmesi: önce ortalar, ikinci dokunuşta yönü izler.
    func cycleTracking() {
        switch location.access {
        case .undetermined: location.requestAccess()
        case .denied: notice = String(localized: "Location is off. You can turn it on in Settings.")
        case .approximate, .precise: map.track(tracking == .follow ? .followWithHeading : .follow)
        }
    }

    var here: Place? {
        location.latest.map {
            Place(name: String(localized: "My location"), address: "", coordinate: Coordinate($0.coordinate))
        }
    }

    // MARK: Harita görünümü

    func setTraffic(_ on: Bool) {
        preferences.showsTraffic = on
        map.apply { $0.showsTraffic = on }
    }

    func setTilted(_ on: Bool) {
        isTilted = on
        map.apply { $0.isTilted = on }
    }

    func setSatellite(_ on: Bool) {
        isSatellite = on
        map.apply { $0.isSatellite = on }
    }

    func setDark(_ on: Bool) {
        guard map.look.isDark != on else { return }
        map.apply { $0.isDark = on }
        if let planner, screen == .route { planner.redraw() }
    }

    // MARK: Ekranlar

    private func go(to next: Screen, remembering: Bool = true) {
        loading?.cancel()
        isLoading = false
        if remembering { history.append(screen) }
        withAnimation(.panel) {
            screen = next
            panel.move(to: next)
        }
    }

    func back() {
        let previous = history.popLast() ?? .home
        if screen == .route {
            planner?.cancel()
            planner = nil
            map.clearRoutes()
        }
        go(to: previous, remembering: false)
        switch previous {
        case .home:
            history = []
            map.clearPlaces()
        case let .results(results):
            showOnMap(results.places)
        case let .place(place):
            focus(on: place)
        case .search, .route, .navigation, .summary:
            break
        }
    }

    func openSearch(_ purpose: SearchPurpose = .destination) {
        search.query = ""
        search.focus(on: map.visibleRegion)
        go(to: .search(purpose))
    }

    // MARK: Arama

    func pick(_ suggestion: PlaceSearch.Suggestion, for purpose: SearchPurpose) {
        let region = map.visibleRegion
        load(title: suggestion.title, for: purpose) { [search] in try await search.places(for: suggestion, near: region) }
    }

    func submitSearch(for purpose: SearchPurpose) {
        let text = search.query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        let region = map.visibleRegion
        load(title: text, for: purpose) { [search] in try await search.places(matching: text, near: region) }
    }

    func pick(_ category: PlaceCategory, for purpose: SearchPurpose = .destination) {
        let region = map.visibleRegion
        load(title: category.title, for: purpose) { [search] in try await search.places(in: category, near: region) }
    }

    private func load(title: String, for purpose: SearchPurpose, _ find: @escaping () async throws -> [Place]) {
        loading?.cancel()
        isLoading = true
        loading = Task {
            defer { if !Task.isCancelled { isLoading = false } }
            do {
                let places = try await find()
                guard !Task.isCancelled else { return }
                if let only = places.first, places.count == 1 || purpose != .destination {
                    choose(only, for: purpose)
                } else if places.isEmpty {
                    notice = String(localized: "Nothing found here. Move the map or try another search.")
                } else {
                    let results = SearchResults(title: title, places: Array(sorted(places).prefix(25)))
                    go(to: .results(results))
                    showOnMap(results.places)
                }
            } catch {
                if !Task.isCancelled {
                    notice = String(localized: "Search isn't available right now. Check your connection.")
                }
            }
        }
    }

    private func sorted(_ places: [Place]) -> [Place] {
        guard let origin = location.latest.map({ Coordinate($0.coordinate) }) else { return places }
        return places.sorted { $0.coordinate.distance(to: origin) < $1.coordinate.distance(to: origin) }
    }

    /// Aramadan seçilen yerin nereye yazılacağı, aramanın neden açıldığına bağlıdır.
    func choose(_ place: Place, for purpose: SearchPurpose) {
        switch purpose {
        case .destination:
            show(place)
        case .origin:
            history.removeAll { $0 == .route }
            go(to: .route, remembering: false)
            planner?.setOrigin(place)
        case let .shortcut(shortcut):
            library.edit { $0.set(place, as: shortcut) }
            history = []
            go(to: .home, remembering: false)
            refreshCommute()
        }
    }

    func useCurrentLocationAsOrigin() {
        go(to: .route, remembering: false)
        history.removeAll { $0 == .route }
        planner?.setOrigin(nil)
    }

    // MARK: Yer kartı

    func show(_ place: Place) {
        go(to: .place(place))
        focus(on: place)
    }

    private func focus(on place: Place) {
        map.show(places: [place], selected: place.id)
        map.panelHeight = panel.height(of: .place(place))
        map.show(place.coordinate)
    }

    private func showOnMap(_ places: [Place]) {
        map.show(places: places)
        map.panelHeight = panel.height(of: screen)
        map.fit(places.map(\.coordinate), padding: UIEdgeInsets(top: 120, left: 40, bottom: 40, right: 40))
    }

    private func showFeature(_ feature: MKMapFeatureAnnotation) {
        guard screen != .navigation, screen != .route else { return }
        loading?.cancel()
        loading = Task {
            guard let place = await search.place(for: feature), !Task.isCancelled else { return }
            replacePlace(with: place)
        }
    }

    private func dropPin(at coordinate: Coordinate) {
        guard screen != .navigation, screen != .route else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        loading?.cancel()
        loading = Task {
            let place = await search.place(at: coordinate)
            guard !Task.isCancelled else { return }
            replacePlace(with: place)
        }
    }

    /// Yer kartı açıkken haritadan başka yere dokunmak geri yığınını uzatmaz.
    private func replacePlace(with place: Place) {
        if case .place = screen {
            go(to: .place(place), remembering: false)
        } else {
            go(to: .place(place))
        }
        map.show(places: [place], selected: place.id)
    }

    /// Yer kartındaki süre: şimdi ve yol boşken
    func estimate(to place: Place) async -> TravelEstimate? {
        guard let here, here.coordinate.distance(to: place.coordinate) > 200 else { return nil }
        let routing = preferences.routing
        guard let now = try? await directions.travelTime(from: here, to: place, mode: .driving, preferences: routing) else { return nil }
        let night = try? await directions.travelTime(
            from: here, to: place, mode: .driving, preferences: routing, departure: TravelEstimate.freeFlowDate(after: .now)
        )
        return TravelEstimate(travelTime: now, freeFlowTime: night)
    }

    // MARK: Rota

    func planRoute(to place: Place) {
        let planner = RoutePlanner(
            destination: place, preferences: preferences, map: map, directions: directions,
            here: { [weak self] in self?.here }
        )
        self.planner = planner
        go(to: .route)
        map.panelHeight = panel.height(of: .route)
        planner.load()
    }

    func startNavigation(preview: Bool) {
        guard let planner, let route = planner.selected else { return }
        Task {
            if !preview {
                guard await location.requestPreciseForNavigation() else {
                    notice = String(localized: "Turn-by-turn guidance needs your precise location. You can preview the route without it.")
                    return
                }
            }
            // Düğmeye üst üste basmak ikinci bir navigasyon başlatmasın.
            guard navigation == nil else { return }
            library.edit { $0.addRecent(planner.destination) }
            planner.cancel()
            let session = NavigationSession(
                route: route, destination: planner.destination, isPreview: preview, isMuted: !preferences.speaks,
                routing: preferences.routing, map: map, location: location, directions: directions
            )
            navigation = session
            go(to: .navigation)
            map.panelHeight = panel.height(of: .navigation)
            session.start()
        }
    }

    func endNavigation() {
        navigation?.stop()
        let hadArrived = navigation?.hasArrived ?? false
        let wasPreview = navigation?.isPreview ?? false
        let trip = navigation?.summary
        navigation = nil
        map.clearRoutes()
        if wasPreview, !hadArrived, planner != nil {
            // Önizlemeden rota seçimine dönülür.
            _ = history.popLast()
            go(to: .route, remembering: false)
            map.panelHeight = panel.height(of: .route)
            planner?.redraw()
        } else {
            planner = nil
            history = []
            map.clearPlaces()
            if let trip {
                trips.edit { $0.add(trip) }
                go(to: .summary(trip), remembering: false)
            } else {
                go(to: .home, remembering: false)
            }
            map.panelHeight = panel.height(of: screen)
            if location.isAuthorized { map.track(.follow) }
        }
    }

    func showTrip(_ trip: TripRecord) {
        go(to: .summary(trip))
    }

    // MARK: Ev ve İş

    func refreshCommute() {
        commute.refresh(library.library, from: location.latest.map { Coordinate($0.coordinate) }, routing: preferences.routing)
    }
}
