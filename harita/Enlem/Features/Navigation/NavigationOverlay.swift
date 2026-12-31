import EnlemCore
import SwiftUI

/// Sürüş sırasında haritanın üstü: sıradaki dönüş, hız, ses ve kamera düğmeleri.
struct NavigationOverlay: View {
    let session: NavigationSession

    var body: some View {
        VStack(spacing: 10) {
            if session.isRerouting {
                RerouteBanner()
            } else if let banner = session.banner, !session.hasArrived {
                TurnBanner(banner: banner)
            }
            if let offer = session.offer {
                OfferBanner(offer: offer, accept: session.acceptOffer, dismiss: session.dismissOffer)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
            Spacer()
        }
        .padding(.horizontal, 12)
        .padding(.top, 4)
        .animation(.panel, value: session.offer)
        .animation(.panel, value: session.isRerouting)
        .overlay(alignment: .bottom) {
            FollowingPanel {
                HStack(alignment: .bottom) {
                    // Altında Apple logosu durur; örtülmemesi gerekir.
                    if let speed = session.speed, !session.hasArrived { SpeedBadge(speed: speed).padding(.bottom, 18) }
                    Spacer()
                    VStack(spacing: 0) {
                        MapButton(symbol: session.isMuted ? "speaker.slash.fill" : "speaker.wave.2.fill", label: "Voice guidance", isOn: false) {
                            session.isMuted.toggle()
                        }
                        if session.camera == .follow {
                            MapButton(symbol: "map", label: "Route overview") { session.showOverview() }
                        } else {
                            MapButton(symbol: "location.north.line.fill", label: "Recenter", isOn: true) { session.recenter() }
                        }
                    }
                    .padding(4)
                    .floatingSurface()
                }
                .padding(.horizontal, Metrics.edge)
            }
        }
    }
}

/// Bir bakışta okunan dönüş kartı: ok, kalan uzaklık, yol adı.
private struct TurnBanner: View {
    let banner: NavigationSession.Banner

    /// Dönel kavşakta çıkışın sırası, otoyolda numarası; ardından gidilen yön
    private var detail: String? {
        let order = banner.sign.exit.map { TripText.current.exit($0) }, code = banner.sign.exitCode.map { TripText.current.exit($0) }
        let parts = [order ?? code, banner.sign.toward].compactMap { $0 }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .center, spacing: 18) {
                ManeuverGlyph(maneuver: banner.maneuver, size: 62, exit: banner.sign.exit)
                    .foregroundStyle(Color.white)
                VStack(alignment: .leading, spacing: 2) {
                    MeasureText(
                        parts: [banner.distance], font: .system(size: 40, weight: .bold).width(.expanded).monospacedDigit(),
                        unitFont: .system(size: 22, weight: .bold).width(.expanded)
                    )
                    .foregroundStyle(Color.white)
                    Text(banner.sign.primary)
                        .font(.system(size: 21, weight: .semibold))
                        .foregroundStyle(Color.white)
                        .lineLimit(2)
                        .minimumScaleFactor(0.75)
                    if let detail {
                        Text(detail)
                            .font(.system(size: 15, weight: .medium))
                            .foregroundStyle(Color.white.opacity(0.66))
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 20)
            .padding(.vertical, 16)

            if let following = banner.following {
                Rectangle().fill(Color.white.opacity(0.16)).frame(height: 1)
                HStack(spacing: 10) {
                    Text("Then").font(.system(.subheadline, weight: .semibold))
                    ManeuverGlyph(maneuver: following, size: 22)
                    Spacer()
                }
                .foregroundStyle(Color.white)
                .padding(.horizontal, 20)
                .frame(height: 42)
            }
        }
        // Dönüş kartı iki temada da siyahtır: güneşte en okunaklı karşıtlık budur.
        .background(Color.black, in: .rect(cornerRadius: 24, style: .continuous))
        .clipShape(.rect(cornerRadius: 24, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(Color.white.opacity(0.14), lineWidth: 1) }
        .shadow(color: .black.opacity(0.3), radius: 16, y: 8)
        .animation(.value, value: banner.distance)
        .animation(.panel, value: banner.maneuver)
        // Tabela kısadır; ekran okuyucu ne yapılacağını da söyler.
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "\(banner.distance.text), \(banner.instruction)"))
        .accessibilityIdentifier("turn-banner")
    }
}

private struct RerouteBanner: View {
    var body: some View {
        HStack(spacing: 14) {
            ProgressView().tint(.white)
            Text("Finding a new route").font(.system(.title3, weight: .bold)).foregroundStyle(Color.white)
            Spacer()
        }
        .padding(20)
        .background(Color.black, in: .rect(cornerRadius: 24, style: .continuous))
        .shadow(color: .black.opacity(0.3), radius: 16, y: 8)
    }
}

/// Trafik değişti, daha hızlı bir yol var.
private struct OfferBanner: View {
    let offer: NavigationSession.Offer
    let accept: () -> Void
    let dismiss: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Faster route").font(.note).foregroundStyle(Color.inkSecondary)
                Text("Saves \(TripText.current.durationText(offer.saving))").font(.row).foregroundStyle(Color.ink)
            }
            Spacer()
            Button("Switch", action: accept).buttonStyle(CompactButtonStyle())
            CloseButton(action: dismiss)
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 12)
        .floatingSurface()
    }
}

private struct SpeedBadge: View {
    let speed: Int

    var body: some View {
        VStack(spacing: -2) {
            Text(verbatim: "\(speed)")
                .font(.system(size: 26, weight: .bold).width(.expanded))
                .monospacedDigit()
                .foregroundStyle(Color.ink)
            Text(verbatim: TripText.current.usesMiles ? "mph" : TripText.current.language == .turkish ? "km/sa" : "km/h")
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(Color.inkSecondary)
        }
        .frame(minWidth: 70, minHeight: 64)
        .floatingSurface()
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Speed")
        .accessibilityValue(Text(verbatim: "\(speed)"))
    }
}
