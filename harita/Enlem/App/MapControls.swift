import EnlemCore
import MapKit
import SwiftUI

/// Haritanın üstündeki düğmeler: trafik, hızlı aramalar, görünüm, eğim, konum.
struct MapControls: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(alignment: .trailing, spacing: 6) {
            if model.screen == .home {
                ScrollView(.horizontal) {
                    HStack(spacing: 8) {
                        TrafficPill()
                        ForEach(PlaceCategory.allCases, id: \.self) { CategoryPill(category: $0) }
                    }
                    .padding(.horizontal, Metrics.edge)
                    .padding(.vertical, 6)
                }
                .scrollIndicators(.hidden)
                .scrollClipDisabled()
            } else {
                TrafficPill()
                    .padding(.horizontal, Metrics.edge)
                    .padding(.vertical, 6)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            Compass(map: model.map.view).padding(.trailing, Metrics.edge)
            Spacer()
        }
        .overlay(alignment: .bottomTrailing) {
            FollowingPanel {
                VStack(spacing: 10) {
                    MapButton(symbol: "square.2.layers.3d", label: "Satellite view", isOn: model.isSatellite) {
                        model.setSatellite(!model.isSatellite)
                    }
                    MapButton(symbol: model.isTilted ? "view.2d" : "view.3d", label: "3D view", isOn: model.isTilted) {
                        model.setTilted(!model.isTilted)
                    }
                    MapButton(symbol: locationSymbol, label: "My location", tint: .routeLine) { model.cycleTracking() }
                }
            }
            .padding(.trailing, Metrics.edge)
        }
    }

    private var locationSymbol: String {
        switch model.tracking {
        case .none: "location"
        case .follow: "location.fill"
        default: "location.north.line.fill"
        }
    }
}

/// Harita döndürülünce beliren pusula; dokununca kuzeyi yukarı alır.
private struct Compass: UIViewRepresentable {
    let map: MKMapView

    func makeUIView(context: Context) -> MKCompassButton {
        let compass = MKCompassButton(mapView: map)
        compass.compassVisibility = .adaptive
        return compass
    }

    func updateUIView(_ compass: MKCompassButton, context: Context) {}

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: MKCompassButton, context: Context) -> CGSize? {
        uiView.intrinsicContentSize
    }
}

/// İçeriğini panelin üst kenarına bağlar; panel ekranı kaplayınca kaybolur.
/// Panel boyu her karede değiştiği için yalnızca bu küçük görünüm yenilenir.
struct FollowingPanel<Content: View>: View {
    @Environment(AppModel.self) private var model
    @ViewBuilder let content: Content

    var body: some View {
        let limit = model.panel.containerHeight * 0.6
        content
            .padding(.bottom, min(model.panel.height, limit) + 14)
            .opacity(model.panel.height > limit ? 0 : 1)
            .animation(.easeOut(duration: 0.2), value: model.panel.height > limit)
    }
}

/// Canlı trafik anahtarı
struct TrafficPill: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let isOn = model.preferences.showsTraffic
        Button {
            model.setTraffic(!isOn)
        } label: {
            HStack(spacing: 8) {
                LiveDot(isOn: isOn)
                Text(isOn ? "Live traffic" : "Traffic off")
                    .foregroundStyle(isOn ? Color.ink : Color.inkSecondary)
                    .contentTransition(.opacity)
            }
            .modifier(MapPill())
        }
        .buttonStyle(RowButtonStyle())
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .animation(.value, value: isOn)
        .sensoryFeedback(.selection, trigger: isOn)
        .accessibilityLabel("Live traffic")
        .accessibilityAddTraits(isOn ? [.isToggle, .isSelected] : .isToggle)
        .accessibilityIdentifier("traffic")
    }
}

/// Tek dokunuşla yakındaki yerler
private struct CategoryPill: View {
    let category: PlaceCategory
    @Environment(AppModel.self) private var model

    var body: some View {
        Button { model.pick(category) } label: {
            HStack(spacing: 7) {
                Image(systemName: category.symbol).font(.system(.footnote, weight: .semibold)).foregroundStyle(category.tone.content)
                Text(category.title).foregroundStyle(Color.ink)
            }
            .modifier(MapPill())
        }
        .buttonStyle(RowButtonStyle())
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("pill-\(category.rawValue)")
    }
}

/// Harita üstündeki hap biçimli düğmelerin ortak kalıbı
private struct MapPill: ViewModifier {
    func body(content: Content) -> some View {
        content
            .font(.system(.subheadline, design: .rounded, weight: .semibold))
            .padding(.horizontal, 14)
            .frame(minHeight: 40)
            .floatingSurface(.capsule)
    }
}

/// Canlı verinin nabzı. Animasyon ekran sunucusunda ve düşük kare hızında döner;
/// uygulamanın iş parçacığına ve pile yükü yoktur.
private struct LiveDot: UIViewRepresentable {
    let isOn: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func makeUIView(context: Context) -> UIView {
        let dot = UIView()
        dot.layer.cornerRadius = 4
        return dot
    }

    func updateUIView(_ dot: UIView, context: Context) {
        dot.backgroundColor = isOn ? .action : .inkTertiary
        dot.layer.removeAllAnimations()
        guard isOn, !reduceMotion else { return }
        let pulse = CABasicAnimation(keyPath: "opacity")
        pulse.fromValue = 1
        pulse.toValue = 0.3
        pulse.duration = 1.1
        pulse.autoreverses = true
        pulse.repeatCount = .infinity
        pulse.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
        pulse.preferredFrameRateRange = CAFrameRateRange(minimum: 10, maximum: 20, preferred: 15)
        pulse.isRemovedOnCompletion = false
        dot.layer.add(pulse, forKey: "pulse")
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: UIView, context: Context) -> CGSize? {
        CGSize(width: 8, height: 8)
    }
}
