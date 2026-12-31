import EnlemCore
import Foundation
import Observation
import SwiftUI
import UIKit

/// Kullanıcının ayarları.
@Observable
final class Preferences {
    enum Theme: String, CaseIterable, Identifiable {
        case dark, light, system
        var id: Self { self }

        var title: LocalizedStringKey {
            switch self {
            case .dark: "Black"
            case .light: "White"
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
        theme = store.string(forKey: "theme").flatMap(Theme.init) ?? .dark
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

    static func clock(_ date: Date) -> String {
        date.formatted(date: .omitted, time: .shortened)
    }
}
