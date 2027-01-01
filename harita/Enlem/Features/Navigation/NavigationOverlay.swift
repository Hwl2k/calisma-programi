import EnlemCore
import SwiftUI

/// Sürüş sırasında haritanın üstü: sıradaki dönüşün tabelası, hız ve kamera düğmeleri.
struct NavigationOverlay: View {
    let session: NavigationSession

    var body: some View {
        VStack(spacing: 0) {
            if session.isRerouting {
                RerouteSign()
            } else if let banner = session.banner, !session.hasArrived {
                TurnSign(banner: banner)
            }
            Spacer()
        }
        .animation(.panel, value: session.isRerouting)
        .animation(.panel, value: session.hasArrived)
        .sensoryFeedback(.success, trigger: session.hasArrived)
        .overlay(alignment: .bottom) {
            FollowingPanel {
                HStack(alignment: .bottom) {
                    if let speed = session.speed, !session.hasArrived { SpeedBadge(speed: speed) }
                    Spacer()
                    VStack(spacing: 10) {
                        if !session.hasArrived {
                            MapButton(symbol: "exclamationmark.bubble.fill", label: "What's on the road?") { session.open(.report) }
                                .accessibilityIdentifier("report")
                        }
                        if session.camera == .follow {
                            MapButton(symbol: "scope", label: "Route overview") { session.showOverview() }
                        } else {
                            MapButton(symbol: "location.north.line.fill", label: "Recenter", tint: .here) { session.recenter() }
                        }
                    }
                }
                .padding(.horizontal, Metrics.edge)
            }
        }
    }
}

/// Bir bakışta okunan dönüş tabelası: ekranın üstünü boydan boya kaplar.
private struct TurnSign: View {
    let banner: NavigationSession.Banner

    /// Dönel kavşakta çıkışın sırası, otoyolda numarası; ardından gidilen yön
    private var detail: String? {
        let order = banner.sign.exit.map { TripText.current.exit($0) }, code = banner.sign.exitCode.map { TripText.current.exit($0) }
        let parts = [order ?? code, banner.sign.toward].compactMap { $0 }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .center, spacing: 22) {
                // Dönüş değişince yeni ok büyüyerek gelir.
                ZStack {
                    ManeuverGlyph(maneuver: banner.maneuver, size: 58, exit: banner.sign.exit)
                        .id(banner.maneuver)
                        .transition(.asymmetric(insertion: .scale(scale: 0.5).combined(with: .opacity), removal: .opacity))
                }
                VStack(alignment: .leading, spacing: 0) {
                    MeasureText(
                        parts: [banner.distance], font: .system(size: 38, weight: .bold).monospacedDigit(),
                        unitFont: .system(size: 30, weight: .bold)
                    )
                    Text(banner.sign.primary)
                        .font(.system(size: 20, weight: .medium))
                        .lineLimit(2)
                        .minimumScaleFactor(0.75)
                    if let detail {
                        Text(detail)
                            .font(.system(size: 15, weight: .medium))
                            .foregroundStyle(Color.white.opacity(0.72))
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 26)
            .padding(.top, 8)
            .padding(.bottom, 18)

            if let following = banner.following {
                HStack(spacing: 10) {
                    Text("Then").font(.system(.subheadline, weight: .semibold))
                    ManeuverGlyph(maneuver: following, size: 22)
                    Spacer()
                }
                .padding(.horizontal, 26)
                .frame(height: 40)
                .background(Color.white.opacity(0.13))
            }
        }
        .foregroundStyle(Color.white)
        .modifier(RoadSign())
        .animation(.value, value: banner.distance)
        .animation(.panel, value: banner.maneuver)
        // Tabela kısadır; ekran okuyucu ne yapılacağını da söyler.
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "\(banner.distance.text), \(banner.instruction)"))
        .accessibilityIdentifier("turn-banner")
    }
}

private struct RerouteSign: View {
    var body: some View {
        HStack(spacing: 16) {
            ProgressView().tint(.white)
            Text("Finding a new route").font(.system(.title3, weight: .bold)).foregroundStyle(Color.white)
            Spacer()
        }
        .padding(.horizontal, 26)
        .padding(.top, 20)
        .padding(.bottom, 26)
        .modifier(RoadSign())
    }
}

/// Dönüş tabelası iki temada da siyahtır; beyaz yazı güneşte de okunur.
private struct RoadSign: ViewModifier {
    func body(content: Content) -> some View {
        content
            .frame(maxWidth: .infinity)
            .background { Color.sign.ignoresSafeArea(edges: [.top, .horizontal]).shadow(color: .black.opacity(0.3), radius: 10, y: 3) }
    }
}

private struct SpeedBadge: View {
    let speed: Int

    var body: some View {
        VStack(spacing: -2) {
            Text(verbatim: "\(speed)")
                .font(.system(size: 25, weight: .bold))
                .monospacedDigit()
                .contentTransition(.numericText())
                .foregroundStyle(Color.ink)
                .animation(.value, value: speed)
            Text(verbatim: TripText.current.usesMiles ? "mph" : TripText.current.language == .turkish ? "km/sa" : "km/h")
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(Color.inkSecondary)
        }
        .frame(width: 64, height: 64)
        .floatingSurface(.circle)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Speed")
        .accessibilityValue(Text(verbatim: "\(speed)"))
    }
}
