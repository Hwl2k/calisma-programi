import EnlemCore
import Foundation
import Observation
import SwiftUI
import UIKit

/// Kullanıcının ayarları.
@Observable
final class Preferences {
    enum Theme: String, CaseIterable, Identifiable {
        case light, dark, system
        var id: Self { self }

        var title: LocalizedStringKey {
            switch self {
            case .light: "Light"
            case .dark: "Dark"
            case .system: "Automatic"
            }
        }

        var interfaceStyle: UIUserInterfaceStyle {
            switch self {
            case .dark: .dark
            case .light: .light
            case .system: .unspecified
            }
        }
    }

    var theme: Theme { didSet { store.set(theme.rawValue, forKey: "theme") } }
    var showsTraffic: Bool { didSet { store.set(showsTraffic, forKey: "traffic") } }
    var speaks: Bool { didSet { store.set(speaks, forKey: "voice") } }
    var avoidsTolls: Bool { didSet { store.set(avoidsTolls, forKey: "avoidTolls") } }
    var avoidsHighways: Bool { didSet { store.set(avoidsHighways, forKey: "avoidHighways") } }

    @ObservationIgnored private let store: UserDefaults

    init(store: UserDefaults = .standard) {
        self.store = store
        store.register(defaults: ["traffic": true, "voice": true])
        theme = store.string(forKey: "theme").flatMap(Theme.init) ?? .system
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
