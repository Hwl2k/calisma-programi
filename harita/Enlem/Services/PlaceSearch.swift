import EnlemCore
import Foundation
import Observation

/// Yazarken öneri getirir, kategoriyi ve haritadaki noktayı gerçek yerlere çevirir.
@Observable
final class PlaceSearch {
    struct Suggestion: Identifiable, Hashable {
        let id: Int
        let place: Place
        let highlights: [Range<String.Index>]
    }

    private(set) var suggestions: [Suggestion] = []
    private(set) var hasFailed = false

    var query = "" {
        didSet { if query != oldValue { suggest() } }
    }

    /// Öneriler haritada görünen yere öncelik verir.
    @ObservationIgnored var center = MapController.fallback
    @ObservationIgnored private var work: Task<Void, Never>?

    private func suggest() {
        work?.cancel()
        hasFailed = false
        let text = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.count > 1 else {
            suggestions = []
            return
        }
        work = Task {
            // Her harfte değil, yazmaya kısa bir ara verilince sorulur.
            try? await Task.sleep(for: .milliseconds(260))
            guard !Task.isCancelled else { return }
            do {
                let places = try await places(matching: text, near: center)
                guard !Task.isCancelled else { return }
                suggestions = places.prefix(10).enumerated().map { index, place in
                    Suggestion(id: index, place: place, highlights: Self.matches(of: text, in: place.name))
                }
            } catch {
                guard !Task.isCancelled else { return }
                suggestions = []
                hasFailed = true
            }
        }
    }

    private static func matches(of text: String, in name: String) -> [Range<String.Index>] {
        text.split(separator: " ").compactMap {
            name.range(of: $0, options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "tr_TR"))
        }
    }

    func places(matching text: String, near center: Coordinate) async throws -> [Place] {
        try await Web.load(OpenPlaces.search(text, near: center)) { try OpenPlaces.places(from: $0) }
    }

    func places(in category: PlaceCategory, near center: Coordinate) async throws -> [Place] {
        let name = category.title
        return try await Web.load(OpenPlaces.nearby(category, around: center)) { try OpenPlaces.places(from: $0, fallback: name) }
            .map { place in
                var place = place
                place.category = category
                return place
            }
    }

    /// Haritadaki simgenin adresi eklenir; bulunamazsa adı yeter.
    func addAddress(to place: Place) async -> Place {
        var place = place
        if let near = try? await address(of: place.coordinate) { place.address = near.name == place.name ? near.address : near.line }
        return place
    }

    /// Basılı tutulan noktanın adresi; bulunamazsa koordinatla döner.
    func place(at coordinate: Coordinate) async -> Place {
        guard let near = try? await address(of: coordinate) else {
            return Place(name: String(localized: "Dropped pin"), address: coordinate.formatted, coordinate: coordinate)
        }
        return Place(name: near.name, address: near.address, coordinate: coordinate)
    }

    private func address(of coordinate: Coordinate) async throws -> Place? {
        try await Web.load(OpenPlaces.address(of: coordinate)) { try OpenPlaces.places(from: $0) }.first
    }
}

extension Place {
    /// Adı ve adresi tek satırda
    var line: String { address.isEmpty ? name : name + ", " + address }

    var symbol: String { category?.symbol ?? "mappin" }
}

extension Coordinate {
    var formatted: String {
        latitude.formatted(.number.precision(.fractionLength(5))) + ", " + longitude.formatted(.number.precision(.fractionLength(5)))
    }
}

extension PlaceCategory {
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
