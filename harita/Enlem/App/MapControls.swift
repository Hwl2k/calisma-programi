import EnlemCore
import SwiftUI

/// Haritanın üstündeki düğmeler: geri, trafik, pusula, eğim, konum.
struct MapControls: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(spacing: 10) {
            HStack(alignment: .top) {
                switch model.screen {
                case .route, .pick:
                    MapButton(symbol: "arrow.left", label: "Back") { model.back() }.accessibilityIdentifier("back")
                case .transit:
                    MapButton(symbol: "arrow.left", label: "End the trip") { model.endTransit() }
                default:
                    TrafficPill()
                }
                Spacer()
                if abs(Heading.delta(from: 0, to: model.mapHeading)) > 3 {
                    Compass(heading: model.mapHeading) { model.map.faceNorth() }.transition(.opacity)
                }
            }
            .padding(.horizontal, Metrics.edge)
            .padding(.top, 6)
            Spacer()
        }
        .animation(.value, value: model.screen)
        .overlay(alignment: .bottom) {
            FollowingPanel {
                HStack(alignment: .bottom) {
                    MapCredit()
                    Spacer()
                    VStack(spacing: 10) {
                        MapButton(symbol: model.isTilted ? "view.2d" : "view.3d", label: "3D view", isOn: model.isTilted) {
                            model.setTilted(!model.isTilted)
                        }
                        MapButton(symbol: locationSymbol, label: "My location") { model.cycleTracking() }
                    }
                }
                .padding(.horizontal, Metrics.edge)
            }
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
private struct Compass: View {
    let heading: Double
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 1) {
                Image(systemName: "arrowtriangle.up.fill").font(.system(size: 11)).foregroundStyle(Color.alertRed)
                Text(verbatim: TripText.current.language == .turkish ? "K" : "N").font(.system(size: 14, weight: .bold)).foregroundStyle(Color.ink)
            }
            .rotationEffect(.degrees(-heading))
            .frame(width: 44, height: 44)
            .floatingSurface(.circle)
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityLabel("Face north")
    }
}

/// Harita verisinin kaynağı. OpenStreetMap lisansı görünür durmasını ister.
struct MapCredit: View {
    var body: some View {
        Link(destination: URL(string: "https://www.openstreetmap.org/copyright")!) {
            Text(verbatim: "© OpenStreetMap")
                .font(.system(size: 10, weight: .medium))
                .foregroundStyle(Color.ink.opacity(0.75))
                .padding(.horizontal, 7)
                .padding(.vertical, 4)
                .background(Color.surface.opacity(0.6), in: .capsule)
                .padding(.vertical, 8)
        }
        .dynamicTypeSize(.large)
        .accessibilityLabel("Map data from OpenStreetMap")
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
        let hasKey = model.preferences.trafficKey != nil
        let isOn = hasKey && model.preferences.showsTraffic
        Button {
            // Canlı trafik kullanıcının kendi anahtarıyla açılır; nasıl alınacağı ayarlarda yazar.
            if hasKey { model.setTraffic(!isOn) } else { model.showsSettings = true }
        } label: {
            HStack(spacing: 8) {
                LiveDot(isOn: isOn)
                Text(isOn ? "Live traffic" : hasKey ? "Traffic off" : "Turn on live traffic")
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

/// Harita üstündeki hap biçimli düğme
private struct MapPill: ViewModifier {
    func body(content: Content) -> some View {
        content
            .font(.system(.subheadline, weight: .semibold))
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
        dot.backgroundColor = isOn ? .trafficFree : .inkTertiary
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
