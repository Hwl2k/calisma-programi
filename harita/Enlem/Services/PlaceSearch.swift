import EnlemCore
import MapKit
import Observation

/// Yazarken öneri getirir, seçilen öneriyi ya da kategoriyi gerçek yerlere çevirir.
@Observable
final class PlaceSearch: NSObject {
    struct Suggestion: Identifiable, Hashable {
        let id: Int
        let title: String
        let subtitle: String
        let highlights: [Range<Int>]
        fileprivate let completion: MKLocalSearchCompletion
    }

    private(set) var suggestions: [Suggestion] = []
    private(set) var hasFailed = false

    var query = "" {
        didSet {
            guard query != oldValue else { return }
            let text = query.trimmingCharacters(in: .whitespacesAndNewlines)
            hasFailed = false
            if text.isEmpty {
                completer.cancel()
                suggestions = []
            } else {
                completer.queryFragment = text
            }
        }
    }

    @ObservationIgnored private let completer = MKLocalSearchCompleter()

    override init() {
        super.init()
        completer.delegate = self
        completer.resultTypes = [.address, .pointOfInterest, .query]
    }

    /// Öneriler haritada görünen bölgeye öncelik verir.
    func focus(on region: MKCoordinateRegion) {
        completer.region = region
    }

    func places(for suggestion: Suggestion, near region: MKCoordinateRegion) async throws -> [Place] {
        let request = MKLocalSearch.Request(completion: suggestion.completion)
        request.region = region
        return try await run(request)
    }

    /// Klavyede "Ara"ya basılınca: yazılan metnin tümü aranır.
    func places(matching text: String, near region: MKCoordinateRegion) async throws -> [Place] {
        let request = MKLocalSearch.Request()
        request.naturalLanguageQuery = text
        request.region = region
        return try await run(request)
    }

    func places(in category: PlaceCategory, near region: MKCoordinateRegion) async throws -> [Place] {
        let request = MKLocalPointsOfInterestRequest(coordinateRegion: region)
        request.pointOfInterestFilter = MKPointOfInterestFilter(including: category.mapCategories)
        let response = try await MKLocalSearch(request: request).start()
        return response.mapItems.map { Place($0) }
    }

    private func run(_ request: MKLocalSearch.Request) async throws -> [Place] {
        try await MKLocalSearch(request: request).start().mapItems.map { Place($0) }
    }

    /// Haritada dokunulan yer; bilgisi alınamazsa nil
    func place(for feature: MKMapFeatureAnnotation) async -> Place? {
        let request = MKMapItemRequest(mapFeatureAnnotation: feature)
        defer { withExtendedLifetime(request) {} }
        return await withCheckedContinuation { answer in
            // Yanıtın hangi iş parçacığında geleceği belli değildir; orada yalnızca kendi türümüze çevrilir.
            request.getMapItem { @Sendable item, _ in answer.resume(returning: item.map { Place($0) }) }
        }
    }

    /// Basılı tutulan noktanın adresi; bulunamazsa koordinatla döner.
    func place(at coordinate: Coordinate) async -> Place {
        let location = CLLocation(latitude: coordinate.latitude, longitude: coordinate.longitude)
        let mark = try? await CLGeocoder().reverseGeocodeLocation(location).first
        let name = mark?.streetLine ?? mark?.name ?? String(localized: "Dropped pin")
        let address = mark?.areaLine ?? coordinate.formatted
        return Place(name: name, address: address, coordinate: coordinate)
    }
}

extension PlaceSearch: MKLocalSearchCompleterDelegate {
    func completerDidUpdateResults(_ completer: MKLocalSearchCompleter) {
        guard !query.isEmpty else { return }
        suggestions = completer.results.enumerated().map { index, result in
            Suggestion(
                id: index, title: result.title, subtitle: result.subtitle,
                highlights: result.titleHighlightRanges.compactMap { value in
                    let range = value.rangeValue
                    return range.length > 0 ? range.location..<range.location + range.length : nil
                },
                completion: result
            )
        }
    }

    func completer(_ completer: MKLocalSearchCompleter, didFailWithError error: any Error) {
        guard !query.isEmpty else { return }
        suggestions = []
        hasFailed = true
    }
}

// MARK: - MapKit'ten kendi türlerimize

nonisolated extension Place {
    init(_ item: MKMapItem) {
        let mark = item.placemark
        self.init(
            id: item.identifier?.rawValue,
            name: item.name ?? mark.name ?? mark.streetLine ?? "",
            address: mark.fullLine,
            coordinate: Coordinate(mark.coordinate),
            category: item.pointOfInterestCategory.flatMap(PlaceCategory.init),
            phone: item.phoneNumber,
            website: item.url
        )
    }

    var symbol: String { category?.symbol ?? "mappin" }
}

nonisolated extension CLPlacemark {
    /// "Büyükdere Cd. 12"
    var streetLine: String? {
        guard let thoroughfare else { return nil }
        return [thoroughfare, subThoroughfare].compactMap(\.self).joined(separator: " ")
    }

    /// "Levent, Beşiktaş, İstanbul": yinelenen parçalar atılır.
    var areaLine: String? {
        var parts: [String] = []
        for part in [subLocality, subAdministrativeArea ?? locality, administrativeArea].compactMap(\.self) where !parts.contains(part) {
            parts.append(part)
        }
        return parts.isEmpty ? country : parts.joined(separator: ", ")
    }

    var fullLine: String {
        [streetLine, areaLine].compactMap(\.self).joined(separator: ", ")
    }
}

extension Coordinate {
    var formatted: String {
        latitude.formatted(.number.precision(.fractionLength(5))) + ", " + longitude.formatted(.number.precision(.fractionLength(5)))
    }
}

nonisolated extension PlaceCategory {
    init?(_ category: MKPointOfInterestCategory) {
        guard let match = Self.allCases.first(where: { $0.mapCategories.contains(category) }) else { return nil }
        self = match
    }

    var mapCategories: [MKPointOfInterestCategory] {
        switch self {
        case .fuel: [.gasStation]
        case .charging: [.evCharger]
        case .parking: [.parking]
        case .food: [.restaurant]
        case .coffee: [.cafe, .bakery]
        case .market: [.foodMarket, .store]
        case .pharmacy: [.pharmacy]
        case .hospital: [.hospital]
        case .atm: [.atm, .bank]
        case .hotel: [.hotel]
        }
    }

    var symbol: String {
        switch self {
        case .fuel: "fuelpump.fill"
        case .charging: "bolt.fill"
        case .parking: "parkingsign"
        case .food: "fork.knife"
        case .coffee: "cup.and.saucer.fill"
        case .market: "cart.fill"
        case .pharmacy: "cross.case.fill"
        case .hospital: "cross.fill"
        case .atm: "creditcard.fill"
        case .hotel: "bed.double.fill"
        }
    }

    var title: String {
        switch self {
        case .fuel: String(localized: "Fuel")
        case .charging: String(localized: "Charging")
        case .parking: String(localized: "Parking")
        case .food: String(localized: "Food")
        case .coffee: String(localized: "Coffee")
        case .market: String(localized: "Market")
        case .pharmacy: String(localized: "Pharmacy")
        case .hospital: String(localized: "Hospital")
        case .atm: String(localized: "ATM")
        case .hotel: String(localized: "Hotel")
        }
    }
}
