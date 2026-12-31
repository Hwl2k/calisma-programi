import EnlemCore
import SwiftUI

/// Seçilen yer: ne, nerede, trafikle kaç dakika; tek dokunuşla yol tarifi.
struct PlacePanel: View {
    let place: Place
    @Environment(AppModel.self) private var model
    @Environment(\.openURL) private var openURL
    @State private var estimate: TravelEstimate?
    @State private var isEstimating = true

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            PanelHeader(title: place.name, subtitle: place.address, symbol: place.symbol, tone: place.tone)

            HStack(alignment: .center, spacing: 14) {
                if let estimate {
                    MeasureText(parts: TripText.current.duration(estimate.travelTime)).foregroundStyle(Color.ink)
                    TrafficTag(estimate: estimate)
                } else if isEstimating, model.location.isAuthorized {
                    Capsule().fill(Color.surfaceRaised).frame(width: 118, height: 34)
                        .accessibilityLabel("Loading")
                }
                Spacer(minLength: 0)
                if let distance {
                    Text(distance).font(.note).monospacedDigit().foregroundStyle(Color.inkSecondary)
                }
            }
            .frame(minHeight: 44)
            .padding(.horizontal, Metrics.edge)
            .animation(.value, value: estimate)

            VStack(spacing: 10) {
                Button { model.planRoute(to: place) } label: {
                    Label("Directions", systemImage: "arrow.triangle.turn.up.right.diamond.fill")
                }
                .buttonStyle(PrimaryButtonStyle())
                .accessibilityIdentifier("directions")
                HStack(spacing: 10) {
                    let isFavorite = model.library.library.isFavorite(place)
                    secondary(isFavorite ? "Saved" : "Save", isFavorite ? "star.fill" : "star") {
                        model.library.edit { $0.toggleFavorite(place) }
                    }
                    .sensoryFeedback(.success, trigger: isFavorite)
                    if let phone = place.phone, let url = URL(string: "tel:" + phone.filter { $0.isNumber || $0 == "+" }) {
                        secondary("Call", "phone.fill") { openURL(url) }
                    }
                    if let website = place.website {
                        secondary("Website", "safari.fill") { openURL(website) }
                    }
                    ShareLink(item: shareURL, subject: Text(place.name)) {
                        action("Share", "square.and.arrow.up")
                    }
                    .buttonStyle(SecondaryButtonStyle())
                }
            }
            .padding(.horizontal, Metrics.edge)
            .padding(.top, 14)
            .padding(.bottom, 12)
        }
        .fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height in
            // Kart kapanırken gelen ölçü, açılan ekranın boyunu bozmasın.
            if model.screen == .place(place) { model.panel.fitPlace(height, on: model.screen) }
        }
        .task {
            estimate = await model.estimate(to: place)
            isEstimating = false
        }
    }

    private var distance: String? {
        model.location.place.map { TripText.current.distance($0.distance(to: place.coordinate)).text }
    }

    private func secondary(_ title: LocalizedStringKey, _ symbol: String, perform: @escaping () -> Void) -> some View {
        Button(action: perform) { action(title, symbol) }.buttonStyle(SecondaryButtonStyle())
    }

    private func action(_ title: LocalizedStringKey, _ symbol: String) -> some View {
        VStack(spacing: 5) {
            Image(systemName: symbol).font(.system(size: 16, weight: .semibold))
            Text(title).font(.system(.caption, design: .rounded, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
        }
    }

    /// Paylaşılan bağlantı her telefonda açılır.
    private var shareURL: URL {
        var link = URLComponents(string: "https://maps.apple.com/")!
        link.queryItems = [
            URLQueryItem(name: "ll", value: "\(place.coordinate.latitude),\(place.coordinate.longitude)"),
            URLQueryItem(name: "q", value: place.name)
        ]
        return link.url!
    }
}
