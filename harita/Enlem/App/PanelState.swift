import EnlemCore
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

    /// Navigasyonda panel: ince çubuk, yarım ekran kart ya da açılmış liste
    enum Drive: Equatable { case bar, card, page }
    private(set) var drive = Drive.bar
    private var cardHeight: CGFloat = 300

    /// Yer kartı içeriği kadardır; uzun adlarda uzar.
    private var placeHeight: CGFloat = 268

    /// Büyük yazı seçiliyken panel de uzar; kartlar kesilmez.
    var textScale: CGFloat = 1
    @ObservationIgnored var containerHeight: CGFloat = 852
    @ObservationIgnored var onSettle: (CGFloat) -> Void = { _ in }
    @ObservationIgnored private var settle: Task<Void, Never>?

    private static let homeCompact: CGFloat = 352

    private func scaled(_ height: CGFloat) -> CGFloat {
        (height * (0.8 + 0.2 * textScale)).rounded()
    }

    /// Ekranın panel boyları, küçükten büyüğe. Küçük telefonlarda harita hep görünür kalır.
    func detents(for screen: AppModel.Screen) -> [CGFloat] {
        let limit = containerHeight * 0.56
        return switch screen {
        case .home: [scaled(Self.homeCompact)]
        case .search: []
        case .results: [scaled(190), min(400, limit)]
        case .place: [min(placeHeight, containerHeight * 0.62)]
        case .pick: [scaled(196)]
        case .route: [190, min(scaled(480), limit)]
        case .navigation: drive == .card ? [min(cardHeight, limit)] : [Self.bar, min(440, limit)]
        case .transit: [min(scaled(440), limit), containerHeight * 0.8]
        case .summary: [min(scaled(560), containerHeight * 0.72)]
        }
    }

    func allDetents(for screen: AppModel.Screen) -> Set<PresentationDetent> {
        var all = Set(detents(for: screen).map(PresentationDetent.height))
        switch screen {
        case .home, .search, .results, .route: all.insert(.large)
        case .place, .pick, .navigation, .transit, .summary: break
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

    private static let bar: CGFloat = 104

    func setDrive(_ next: Drive) {
        guard drive != next else { return }
        withAnimation(.panel) {
            drive = next
            let sizes = detents(for: .navigation)
            compactHeight = next == .page ? 0 : sizes[0]
            detent = .height(next == .page ? sizes[1] : sizes[0])
        }
    }

    /// Kart içeriği kadar yükselir.
    func fitCard(_ content: CGFloat) {
        guard drive == .card, abs(content - cardHeight) > 1 else { return }
        cardHeight = content
        withAnimation(.panel) { detent = .height(detents(for: .navigation)[0]) }
    }

    func move(to screen: AppModel.Screen) {
        drive = .bar
        compactHeight = detents(for: screen).first ?? 0
        detent = if case .search = screen { .large } else { .height(height(of: screen)) }
    }

    func fitPlace(_ content: CGFloat, on screen: AppModel.Screen) {
        guard abs(content - placeHeight) > 1 else { return }
        placeHeight = content
        withAnimation(.panel) { move(to: screen) }
    }
}
