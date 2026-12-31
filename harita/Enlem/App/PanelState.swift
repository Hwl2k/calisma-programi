import Observation
import SwiftUI

/// Alt panelin boyu. Haritanın düğmeleri ve Apple logosu panelin üst kenarını izler.
@Observable
final class PanelState {
    /// Panelin o anki yüksekliği; sürüklerken her karede değişir.
    var height: CGFloat = 0 {
        didSet {
            guard height != oldValue else { return }
            settle?.cancel()
            settle = Task {
                try? await Task.sleep(for: .milliseconds(140))
                if !Task.isCancelled { onSettle(min(height, containerHeight * 0.6)) }
            }
        }
    }

    var detent = PresentationDetent.height(PanelState.homeCompact)

    @ObservationIgnored var containerHeight: CGFloat = 852
    @ObservationIgnored var onSettle: (CGFloat) -> Void = { _ in }
    @ObservationIgnored private var settle: Task<Void, Never>?

    static let homeCompact: CGFloat = 188

    /// Ekranın panel boyları, küçükten büyüğe. Küçük telefonlarda harita hep görünür kalır.
    func detents(for screen: AppModel.Screen) -> [CGFloat] {
        let limit = containerHeight * 0.56
        return switch screen {
        case .home: [Self.homeCompact]
        case .search: []
        case .results: [Self.homeCompact, min(400, limit)]
        case .place: [min(312, limit)]
        case .route: [min(230, limit), min(456, limit)]
        case .navigation: [104, min(420, limit)]
        }
    }

    func allDetents(for screen: AppModel.Screen) -> Set<PresentationDetent> {
        var all = Set(detents(for: screen).map(PresentationDetent.height))
        switch screen {
        case .home, .search, .results, .route: all.insert(.large)
        case .place, .navigation: break
        }
        return all
    }

    /// Ekran açılırken panelin alacağı boy
    func height(of screen: AppModel.Screen) -> CGFloat {
        switch screen {
        case .results, .route: detents(for: screen).last ?? 0
        default: detents(for: screen).first ?? containerHeight * 0.9
        }
    }

    func move(to screen: AppModel.Screen) {
        detent = if case .search = screen { .large } else { .height(height(of: screen)) }
    }
}
