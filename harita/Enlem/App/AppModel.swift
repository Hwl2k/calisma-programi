import EnlemCore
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
        /// Haritayı kaydırarak nokta seçme
        case pick(SearchPurpose)
        case route
        case navigation
        case transit
        case summary(TripRecord)
    }

    let preferences: Preferences
    let library = LibraryStore(file: AppModel.placesFile)
    let trips = TripStore(file: AppModel.placesFile.deletingPathExtension().appendingPathExtension("trips.json"))
    let location = LocationService()
    let search = PlaceSearch()
    let panel = PanelState()
    let commute: Commute
    let alerts: AlertService
    @ObservationIgnored let map = MapController()
    @ObservationIgnored private let directions: DirectionsService

    private(set) var screen = Screen.home
    private(set) var planner: RoutePlanner?
    private(set) var navigation: NavigationSession?
    private(set) var transit: TransitSession?
    private(set) var tracking = Tracking.none
    private(set) var isTilted = false
    /// Haritanın baktığı yön (derece); pusula için
    private(set) var mapHeading = 0.0
    private(set) var isNight = false
    /// Haritadan seçerken ortadaki noktanın adresi
    private(set) var picked: Place?
    var showsSettings = false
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
        let preferences = Preferences()
        self.preferences = preferences
        directions = DirectionsService(preferences: preferences)
        commute = Commute(directions: directions)
        alerts = AlertService(
            file: AppModel.placesFile.deletingPathExtension().appendingPathExtension("reports.json"), preferences: preferences
        )
        map.onGesture = { [weak self] in self?.navigation?.userMovedMap() }
        map.onTrackingChange = { [weak self] in self?.tracking = $0 }
        map.onSelectRoute = { [weak self] in self?.planner?.select($0) }
        map.onSelectPlace = { [weak self] in self?.show($0) }
        map.onSelectFeature = { [weak self] in self?.showFeature($0) }
        map.onLongPress = { [weak self] in self?.dropPin(at: $0) }
        map.onRotate = { [weak self] heading in
            guard let self, abs(heading - self.mapHeading) > 1 else { return }
            self.mapHeading = heading
        }
        map.onSettle = { [weak self] in self?.mapDidSettle(at: $0) }
        location.onHeading = { [weak self] in self?.map.setUserHeading($0) }
        location.onMove = { [weak self] in
            self?.map.setUser($0)
            self?.transit?.move(to: $0)
        }
        panel.onSettle = { [weak self] in self?.map.panelHeight = $0 }
        updateNight()
        applyLook()
        location.start()
    }

    /// Ayarlardaki renk, trafik ve araç haritaya işlenir.
    func applyLook() {
        map.apply {
            $0.isDark = style == .dark
            $0.showsTraffic = preferences.showsTraffic
            $0.trafficKey = preferences.trafficKey
            $0.routeColor = preferences.routeColor.hex
        }
    }

    var style: UIUserInterfaceStyle {
        switch preferences.theme {
        case .auto: isNight ? .dark : .light
        case .dark: .dark
        case .light: .light
        }
    }

    func updateNight() {
        let night = Daylight.isNight(at: location.place ?? MapController.fallback, .now)
        if night != isNight { isNight = night }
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
        updateNight()
        if screen == .home { refreshCommute() }
        if screen == .route, let planner, planner.phase == .needsOrigin { planner.load() }
    }

    /// Konum düğmesi: önce ortalar, ikinci dokunuşta yönü izler.
    func cycleTracking() {
        switch location.access {
        case .undetermined: location.requestAccess()
        case .denied: notice = String(localized: "Location is off. You can turn it on in Settings.")
        case .approximate, .precise: map.track(tracking == .follow ? .heading : .follow)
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
        applyLook()
    }

    func setTilted(_ on: Bool) {
        isTilted = on
        map.apply { $0.isTilted = on }
    }

    // MARK: Ekranlar

    private func go(to next: Screen, remembering: Bool = true) {
        loading?.cancel()
        isLoading = false
        showsSettings = false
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
            if location.isAuthorized { map.track(.follow) }
        case let .results(results):
            showOnMap(results.places)
        case let .place(place):
            focus(on: place)
        case .search, .pick, .route, .navigation, .transit, .summary:
            break
        }
    }

    func openSearch(_ purpose: SearchPurpose = .destination) {
        search.query = ""
        search.center = map.center
        go(to: .search(purpose))
    }

    // MARK: Arama

    func submitSearch(for purpose: SearchPurpose) {
        let text = search.query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        let center = map.center
        load(title: text, for: purpose) { [search] in try await search.places(matching: text, near: center) }
    }

    func pick(_ category: PlaceCategory, for purpose: SearchPurpose = .destination) {
        let center = map.center
        load(title: category.title, for: purpose) { [search] in try await search.places(in: category, near: center) }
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
                    let results = SearchResults(title: title, places: Array(places.prefix(25)))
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
            if location.isAuthorized { map.track(.follow) }
        }
    }

    // MARK: Haritadan seçme

    func openPicker(for purpose: SearchPurpose) {
        history.removeAll { $0 == .search(purpose) }
        go(to: .pick(purpose), remembering: false)
        map.clearPlaces()
        map.panelHeight = panel.height(of: screen)
        picked = nil
        mapDidSettle(at: map.center)
    }

    private func mapDidSettle(at center: Coordinate) {
        guard case .pick = screen, picked?.coordinate != center else { return }
        picked = nil
        loading?.cancel()
        loading = Task {
            try? await Task.sleep(for: .milliseconds(250))
            guard !Task.isCancelled else { return }
            let place = await search.place(at: center)
            if !Task.isCancelled { picked = place }
        }
    }

    func usePicked(for purpose: SearchPurpose) {
        guard let picked else { return }
        // "Buraya git" yer kartına uğramadan yolu açar.
        if purpose == .destination { planRoute(to: picked) } else { choose(picked, for: purpose) }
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

    private var acceptsNewPlace: Bool {
        switch screen {
        case .home, .results, .place, .summary: true
        case .search, .pick, .route, .navigation, .transit: false
        }
    }

    private func showFeature(_ place: Place) {
        guard acceptsNewPlace else { return }
        replacePlace(with: place)
        loading = Task {
            let full = await search.addAddress(to: place)
            guard !Task.isCancelled, screen == .place(place) else { return }
            replacePlace(with: full)
        }
    }

    private func dropPin(at coordinate: Coordinate) {
        guard acceptsNewPlace else { return }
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

    /// Yer kartındaki süre
    func estimate(to place: Place) async -> TravelEstimate? {
        guard let here, here.coordinate.distance(to: place.coordinate) > 200 else { return nil }
        return try? await directions.estimate(from: here.coordinate, to: place.coordinate)
    }

    // MARK: Rota

    func planRoute(to place: Place, mode: TravelMode? = nil) {
        let planner = RoutePlanner(
            destination: place, mode: mode, map: map, directions: directions,
            here: { [weak self] in self?.here }
        )
        self.planner = planner
        go(to: .route)
        map.panelHeight = panel.height(of: .route)
        planner.load()
    }

    /// Park yerine yürüyerek gidilir.
    func walkToCar() {
        if let car = library.library.parked { planRoute(to: car, mode: .walking) }
    }

    /// Bulunduğumuz yer, adresi öğrenilince adıyla kaydedilir.
    func parkHere() {
        guard let here else {
            notice = String(localized: "Location is off. You can turn it on in Settings.")
            return
        }
        Task {
            let place = await search.place(at: here.coordinate)
            library.edit { $0.park(place) }
        }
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
                route: route, destination: planner.destination, isPreview: preview, preferences: preferences,
                map: map, panel: panel, location: location, directions: directions, alerts: alerts
            )
            session.onFinish = { [weak self] in self?.endNavigation() }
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
        let mode = navigation?.route.mode, destination = navigation?.destination.name ?? ""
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
            if hadArrived, !wasPreview, mode == .driving, let place = here {
                library.edit { $0.park(Place(name: destination, address: "", coordinate: place.coordinate)) }
            } else if hadArrived, !wasPreview, mode == .walking, let car = library.library.parked, car.name == destination {
                library.edit { $0.park(nil) }
            }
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

    // MARK: Toplu taşıma

    func startTransit() {
        guard let planner, let plan = planner.selectedPlan else { return }
        library.edit { $0.addRecent(planner.destination) }
        planner.cancel()
        transit = TransitSession(plan: plan, destination: planner.destination, isMuted: !preferences.speaks, name: preferences.callName)
        location.setNavigating(true, driving: false)
        transit?.start()
        go(to: .transit)
        map.panelHeight = panel.height(of: .transit)
        map.track(.follow)
    }

    func endTransit() {
        transit?.stop()
        transit = nil
        planner = nil
        location.setNavigating(false)
        history = []
        map.clearRoutes()
        map.clearPlaces()
        go(to: .home, remembering: false)
        map.panelHeight = panel.height(of: .home)
        if location.isAuthorized { map.track(.follow) }
    }

    func showTrip(_ trip: TripRecord) {
        go(to: .summary(trip))
    }

    // MARK: Ev ve İş

    func refreshCommute() {
        commute.refresh(library.library, from: location.latest.map { Coordinate($0.coordinate) }, routing: preferences.routing, key: preferences.trafficKey)
    }
}
