import CoreLocation
import EnlemCore
import Observation

/// Telefonun konumu ve pusulası. Konum yalnızca cihazda kullanılır.
@Observable
final class LocationService: NSObject {
    enum Access { case undetermined, denied, approximate, precise }

    private(set) var access: Access = .undetermined
    /// Panellerdeki uzaklıklar için; 40 metreden küçük değişimlerde yenilenmez, listeler boşuna çizilmez.
    private(set) var place: Coordinate?

    @ObservationIgnored private(set) var latest: CLLocation?
    @ObservationIgnored var onLocation: (CLLocation) -> Void = { _ in }
    /// Gezinirken haritadaki nokta için; navigasyonun `onLocation`ından ayrıdır.
    @ObservationIgnored var onMove: (Coordinate) -> Void = { _ in }
    @ObservationIgnored var onHeading: (Double?) -> Void = { _ in }
    @ObservationIgnored private let manager = CLLocationManager()
    @ObservationIgnored private var isNavigating = false

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.distanceFilter = 5
        manager.headingFilter = 3
        updateAccess()
    }

    var isAuthorized: Bool { access == .precise || access == .approximate }

    func requestAccess() {
        manager.requestWhenInUseAuthorization()
    }

    /// Yaklaşık konumla adım adım tarif verilemez; yalnızca bu yolculuk için tam konum istenir.
    func requestPreciseForNavigation() async -> Bool {
        guard access == .approximate else { return access == .precise }
        try? await manager.requestTemporaryFullAccuracyAuthorization(withPurposeKey: "Navigation")
        updateAccess()
        return access == .precise
    }

    func start() {
        guard isAuthorized else { return }
        manager.startUpdatingLocation()
        if CLLocationManager.headingAvailable() { manager.startUpdatingHeading() }
    }

    /// Navigasyonda en yüksek doğruluk açılır ve ekran kilitlenince konum akışı sürer.
    func setNavigating(_ navigating: Bool, driving: Bool = true) {
        isNavigating = navigating
        manager.activityType = navigating ? (driving ? .automotiveNavigation : .fitness) : .other
        manager.desiredAccuracy = navigating ? kCLLocationAccuracyBestForNavigation : kCLLocationAccuracyBest
        manager.distanceFilter = navigating ? kCLDistanceFilterNone : 5
        manager.pausesLocationUpdatesAutomatically = !navigating
        manager.allowsBackgroundLocationUpdates = navigating
        manager.showsBackgroundLocationIndicator = navigating
        start()
    }

    /// Uygulama arka plana geçince, navigasyon yoksa pil harcamayı bırakır.
    func setActive(_ active: Bool) {
        if active {
            start()
        } else if !isNavigating {
            manager.stopUpdatingLocation()
            manager.stopUpdatingHeading()
        }
    }

    private func updateAccess() {
        access = switch manager.authorizationStatus {
        case .notDetermined: .undetermined
        case .denied, .restricted: .denied
        case .authorizedAlways, .authorizedWhenInUse:
            manager.accuracyAuthorization == .fullAccuracy ? .precise : .approximate
        @unknown default: .denied
        }
    }
}

extension LocationService: CLLocationManagerDelegate {
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        updateAccess()
        start()
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let location = locations.last, location.horizontalAccuracy >= 0 else { return }
        latest = location
        let coordinate = Coordinate(location.coordinate)
        if place.map({ $0.distance(to: coordinate) > 40 }) ?? true { place = coordinate }
        onMove(coordinate)
        onLocation(location)
    }

    func locationManager(_ manager: CLLocationManager, didUpdateHeading heading: CLHeading) {
        guard heading.headingAccuracy >= 0 else { return onHeading(nil) }
        onHeading(heading.trueHeading >= 0 ? heading.trueHeading : heading.magneticHeading)
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) {}
}

extension LocationSample {
    init(_ l: CLLocation) {
        self.init(
            coordinate: Coordinate(l.coordinate),
            accuracy: l.horizontalAccuracy,
            speed: l.speed >= 0 ? l.speed : nil,
            course: l.course >= 0 ? l.course : nil,
            time: l.timestamp.timeIntervalSinceReferenceDate
        )
    }
}
