import SwiftUI

/// Harita en altta ve hep aynı; üstünde kontroller, altta panel.
struct RootView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    @State private var isPanelPresented = true

    var body: some View {
        ZStack {
            MapCanvas(controller: model.map)
                .ignoresSafeArea()

            if let session = model.navigation {
                NavigationOverlay(session: session)
            } else {
                MapControls()
                if case .pick = model.screen { CenterPin() }
            }
        }
        .background(WindowTheme(style: model.style))
        .onGeometryChange(for: CGFloat.self) { $0.size.height + $0.safeAreaInsets.top + $0.safeAreaInsets.bottom } action: {
            model.panel.containerHeight = $0
        }
        .sheet(isPresented: $isPanelPresented) {
            PanelView().environment(model).tint(Color.action)
        }
        .onChange(of: model.style) { model.applyLook() }
        .onChange(of: model.preferences.routeColor) { model.applyLook() }
        .onChange(of: model.preferences.trafficKey) { model.applyLook() }
        .onChange(of: scenePhase) { model.location.setActive(scenePhase != .background) }
        .onChange(of: model.location.access, initial: true) { model.centerOnUserOnce() }
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            while !Task.isCancelled {
                model.updateNight()
                if model.screen == .home { model.refreshCommute() }
                try? await Task.sleep(for: .seconds(30))
            }
        }
        .onChange(of: model.location.place) { model.locationDidChange() }
    }
}

/// Haritadan seçerken ekranın ortasında duran iğne; ucu haritanın görünen ortasına değer.
private struct CenterPin: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        GeometryReader { area in
            let bottom = model.panel.height(of: model.screen)
            VStack(spacing: 0) {
                Circle().fill(Color.action).frame(width: 40, height: 40)
                    .overlay { Rectangle().fill(Color.onAction).frame(width: 11, height: 11) }
                Rectangle().fill(Color.action).frame(width: 3, height: 24)
            }
            .shadow(color: .black.opacity(0.3), radius: 5, y: 2)
            .position(x: area.size.width / 2, y: (area.size.height - bottom) / 2 - 32)
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Temayı pencerenin tümüne uygular. SwiftUI'nin `preferredColorScheme`i, hep açık duran alt
/// panelde "Otomatik"e dönüşü yansıtmadığı için doğrudan pencere kullanılır.
private struct WindowTheme: UIViewRepresentable {
    let style: UIUserInterfaceStyle

    func makeUIView(context: Context) -> Probe { Probe() }
    func updateUIView(_ probe: Probe, context: Context) { probe.style = style }

    final class Probe: UIView {
        var style = UIUserInterfaceStyle.unspecified { didSet { apply() } }
        override func didMoveToWindow() { apply() }
        private func apply() { window?.overrideUserInterfaceStyle = style }
    }
}

/// Panel küçükken altta yarım kalacak satırları gizler; panel yukarı çekilince belirirler.
struct RevealedByPanel<Content: View>: View {
    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @ViewBuilder let content: Content

    var body: some View {
        content
            .opacity(model.panel.isCompact ? 0 : 1)
            .offset(y: model.panel.isCompact && !reduceMotion ? 28 : 0)
            .animation(.reveal, value: model.panel.isCompact)
    }
}

/// Yeni ekranın içeriği aşağıdan süzülerek gelir; eskisi hemen çekilir.
private struct ScreenEntrance: ViewModifier {
    let screen: AppModel.Screen
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        content
            .id(screen)
            .transition(.asymmetric(insertion: .opacity.combined(with: .offset(y: reduceMotion ? 0 : 26)), removal: .identity))
    }
}

/// Alt panel: o anki ekranın içeriği
struct PanelView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dynamicTypeSize) private var textSize

    var body: some View {
        @Bindable var panel = model.panel
        ZStack(alignment: .top) {
            switch model.screen {
            case .home:
                HomePanel()
            case let .search(purpose):
                SearchPanel(purpose: purpose)
            case let .results(results):
                ResultsPanel(results: results)
            case let .place(place):
                PlacePanel(place: place)
            case let .pick(purpose):
                PickPanel(purpose: purpose)
            case .route:
                if let planner = model.planner { RoutePanel(planner: planner) }
            case .navigation:
                if let session = model.navigation { NavigationPanel(session: session) }
            case .transit:
                if let session = model.transit { TransitPanel(session: session) }
            case let .summary(trip):
                TripSummaryPanel(trip: trip)
            }
        }
        .modifier(ScreenEntrance(screen: model.screen))
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .modifier(DragReleasesButtons())
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { panel.height = $0 }
        .onChange(of: textSize, initial: true) {
            let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(textSize))
            let scale = min(1.65, UIFontMetrics.default.scaledValue(for: 17, compatibleWith: traits) / 17)
            guard scale != panel.textScale else { return }
            panel.textScale = scale
            panel.move(to: model.screen)
        }
        .presentationDetents(panel.allDetents(for: model.screen), selection: $panel.detent)
        .presentationBackground(Color.surface)
        .presentationCornerRadius(28)
        .presentationBackgroundInteraction(.enabled)
        .presentationDragIndicator(.visible)
        .presentationContentInteraction(.resizes)
        .interactiveDismissDisabled()
        .alert(
            model.notice ?? "",
            isPresented: Binding(get: { model.notice != nil }, set: { if !$0 { model.notice = nil } })
        ) {
            Button("OK", role: .cancel) {}
        }
    }
}

/// iOS 18'de panel bir düğmenin üstünden tutulup çekilince düğme de basılmış sayılıyor.
/// Panelle birlikte çalışan bu hareket, parmak dikey kayınca dokunuşu düşürür.
private struct DragReleasesButtons: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 26, *) { content } else { content.gesture(VerticalPan()) }
    }

    private struct VerticalPan: UIGestureRecognizerRepresentable {
        func makeCoordinator(converter: CoordinateSpaceConverter) -> Arbiter { Arbiter() }

        func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
            let pan = UIPanGestureRecognizer()
            pan.cancelsTouchesInView = false
            pan.delegate = context.coordinator
            return pan
        }
    }

    private final class Arbiter: NSObject, UIGestureRecognizerDelegate {
        /// Yatay hareket grafiğindir.
        func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
            guard let pan = recognizer as? UIPanGestureRecognizer else { return true }
            let velocity = pan.velocity(in: pan.view)
            return abs(velocity.y) > abs(velocity.x)
        }

        /// Paneli ve listeyi kaydıran hareketler sürer, düğmeninki kesilir.
        func gestureRecognizer(_ pan: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
            other is UIPanGestureRecognizer
        }
    }
}
