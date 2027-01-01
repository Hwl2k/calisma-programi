import EnlemCore
import Foundation
import Observation
import SwiftUI

/// Kullanıcının ayarları.
@Observable
final class Preferences {
    enum Theme: String, CaseIterable, Identifiable {
        /// Gündüz beyaz, hava kararınca siyah
        case auto, dark, light
        var id: Self { self }

        var title: LocalizedStringKey {
            switch self {
            case .auto: "Black at night"
            case .dark: "Black"
            case .light: "White"
            }
        }
    }

    /// Rota çizgisinin rengi; `plain` siyah temada beyaz, beyaz temada siyahtır.
    enum RouteColor: String, CaseIterable, Identifiable {
        case plain, blue, green, purple, orange
        var id: Self { self }

        var hex: String? {
            switch self {
            case .plain: nil
            case .blue: "#2f6fe0"
            case .green: "#23a45c"
            case .purple: "#7a5af0"
            case .orange: "#e8750a"
            }
        }

        var title: LocalizedStringKey {
            switch self {
            case .plain: "Plain"
            case .blue: "Blue"
            case .green: "Green"
            case .purple: "Purple"
            case .orange: "Orange"
            }
        }
    }

    var vehicle: Vehicle { didSet { store.set(vehicle.rawValue, forKey: "vehicle") } }
    var routeColor: RouteColor { didSet { store.set(routeColor.rawValue, forKey: "routeColor") } }
    /// Walt'un kullanıcıya hitabı: "Kaptan"
    var callName: String { didSet { store.set(callName, forKey: "callName") } }
    /// Canlı trafik için kullanıcının kendi TomTom anahtarı
    var trafficKey: String? { didSet { KeyVault.write(trafficKey) } }
    var theme: Theme { didSet { store.set(theme.rawValue, forKey: "theme") } }
    var showsTraffic: Bool { didSet { store.set(showsTraffic, forKey: "traffic") } }
    var speaks: Bool { didSet { store.set(speaks, forKey: "voice") } }
    var avoidsTolls: Bool { didSet { store.set(avoidsTolls, forKey: "avoidTolls") } }
    var avoidsHighways: Bool { didSet { store.set(avoidsHighways, forKey: "avoidHighways") } }

    @ObservationIgnored private let store: UserDefaults

    init(store: UserDefaults = .standard) {
        self.store = store
        store.register(defaults: ["traffic": true, "voice": true])
        theme = store.string(forKey: "theme").flatMap(Theme.init) ?? .auto
        vehicle = store.string(forKey: "vehicle").flatMap(Vehicle.init) ?? .white
        routeColor = store.string(forKey: "routeColor").flatMap(RouteColor.init) ?? .plain
        callName = store.string(forKey: "callName") ?? ""
        trafficKey = KeyVault.read()
        showsTraffic = store.bool(forKey: "traffic")
        speaks = store.bool(forKey: "voice")
        avoidsTolls = store.bool(forKey: "avoidTolls")
        avoidsHighways = store.bool(forKey: "avoidHighways")
    }

    var routing: RoutePreferences {
        RoutePreferences(avoidsTolls: avoidsTolls, avoidsHighways: avoidsHighways)
    }
}

extension TripText {
    /// Uygulamanın o anki dili ve telefonun ölçü birimi.
    static let current: TripText = {
        let isTurkish = Bundle.main.preferredLocalizations.first?.hasPrefix("tr") ?? false
        return TripText(language: isTurkish ? .turkish : .english, usesMiles: Locale.current.measurementSystem != .metric)
    }()

    static var voiceLanguage: String {
        current.language == .turkish ? "tr-TR" : Locale.current.language.languageCode == .english ? Locale.current.identifier(.bcp47) : "en-US"
    }

    /// Telefonun saat yazımı: "09:05" ya da "9:05 AM"
    @MainActor static func clock(_ date: Date) -> String { clockFormatter.string(from: date) }

    @MainActor private static let clockFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = .autoupdatingCurrent
        formatter.dateStyle = .none
        formatter.timeStyle = .short
        return formatter
    }()

    /// Grafik ekseninde kısa saat: 12 saatlik yazımda "5:00", AM/PM eklenmez.
    @MainActor static func shortClock(_ date: Date) -> String {
        let isTwelveHour = [.oneToTwelve, .zeroToEleven].contains(Locale.current.hourCycle)
        return isTwelveHour ? shortFormatter.string(from: date) : clock(date)
    }

    @MainActor private static let shortFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = .autoupdatingCurrent
        formatter.dateFormat = "h:mm"
        return formatter
    }()
}
