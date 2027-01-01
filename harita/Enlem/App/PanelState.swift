import Observation
import SwiftUI

/// Alt panelin boyu. Haritanın düğmeleri ve Apple logosu panelin üst kenarını izler.
@Observable
final class PanelState {
    /// Panelin o anki yüksekliği; sürüklerken her karede değişir.
    var height: CGFloat = 0 {
        didSet {
            guard height != oldValue else { return }
            let compact = height < compactHeight + 20
            if isCompact != compact { isCompact = compact }
            settle?.cancel()
            settle = Task {
                try? await Task.sleep(for: .milliseconds(140))
                if !Task.isCancelled { onSettle(min(height, containerHeight * 0.6)) }
            }
        }
    }

    /// Panel en küçük boyunda mı? Alttan kesilecek satırlar bu boyda gizlenir.
    private(set) var isCompact = true
    @ObservationIgnored private var compactHeight = PanelState.homeCompact

    var detent = PresentationDetent.height(PanelState.homeCompact)

    /// Yer kartı içeriği kadardır; uzun adlarda uzar.
    private var placeHeight: CGFloat = 268

    /// Büyük yazı seçiliyken panel de uzar; kartlar kesilmez.
    var textScale: CGFloat = 1
    @ObservationIgnored var containerHeight: CGFloat = 852
    @ObservationIgnored var onSettle: (CGFloat) -> Void = { _ in }
    @ObservationIgnored private var settle: Task<Void, Never>?

    private static let homeCompact: CGFloat = 188

    private func scaled(_ height: CGFloat) -> CGFloat {
        (height * (0.8 + 0.2 * textScale)).rounded()
    }

    /// Ekranın panel boyları, küçükten büyüğe. Küçük telefonlarda harita hep görünür kalır.
    func detents(for screen: AppModel.Screen) -> [CGFloat] {
        let limit = containerHeight * 0.56
        return switch screen {
        case .home: [scaled(Self.homeCompact)]
        case .search: []
        case .results: [scaled(Self.homeCompact), min(400, limit)]
        case .place: [min(placeHeight, containerHeight * 0.62)]
        case .route: [190, min(470, limit)]
        case .navigation: [104, min(420, limit)]
        case .summary: [min(scaled(408), containerHeight * 0.62)]
        }
    }

    func allDetents(for screen: AppModel.Screen) -> Set<PresentationDetent> {
        var all = Set(detents(for: screen).map(PresentationDetent.height))
        switch screen {
        case .home, .search, .results, .route: all.insert(.large)
        case .place, .navigation, .summary: break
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
        compactHeight = detents(for: screen).first ?? 0
        detent = if case .search = screen { .large } else { .height(height(of: screen)) }
    }

    func fitPlace(_ content: CGFloat, on screen: AppModel.Screen) {
        guard abs(content - placeHeight) > 1 else { return }
        placeHeight = content
        withAnimation(.panel) { move(to: screen) }
    }
}
