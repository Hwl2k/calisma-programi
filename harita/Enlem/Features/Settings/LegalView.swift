import SwiftUI

/// Gizlilik ve kullanım koşulları. Metinler çevrimdışı da okunabilsin diye uygulamanın içindedir.
struct LegalView: View {
    enum Document: Hashable { case privacy, terms }

    let document: Document

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                ForEach(Array(paragraphs.enumerated()), id: \.offset) { _, paragraph in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(paragraph.title).font(.button).foregroundStyle(Color.ink)
                            .accessibilityAddTraits(.isHeader)
                        Text(paragraph.text).font(.body).foregroundStyle(Color.inkSecondary)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(Metrics.edge)
        }
        .background(Color.surface)
        .navigationTitle(document == .privacy ? "Privacy" : "Terms and safety")
        .navigationBarTitleDisplayMode(.inline)
    }

    private struct Paragraph {
        let title: LocalizedStringKey
        let text: LocalizedStringKey
    }

    private var paragraphs: [Paragraph] {
        switch document {
        case .privacy: [
            Paragraph(
                title: "We collect nothing",
                text: "Enlem has no account, no ads and no tracking. We run no server, so nothing you do in the app reaches us."
            ),
            Paragraph(
                title: "Your location",
                text: "Your location is used on this iPhone to show you on the map, measure traffic and guide you. During navigation it keeps working while the screen is locked, and stops when you end the trip. You can turn it off at any time in Settings."
            ),
            Paragraph(
                title: "Apple's map services",
                text: "The map, search, traffic and directions come from Apple. When you search or ask for a route, your search text and the start and end points are sent to Apple, which handles them under its own privacy policy."
            ),
            Paragraph(
                title: "Saved places",
                text: "Home, Work, favorites, recent places and trip summaries are kept only in the app's storage on this iPhone and in your own device backup. A summary holds the destination, time, distance and speed, never the path you took. Deleting the app deletes them."
            )
        ]
        case .terms: [
            Paragraph(title: "Drive safely", text: "Set your route before you leave and keep your eyes on the road. Traffic signs, the police and actual road conditions always come before the app."),
            // Apple Developer Program lisansı madde 3.3.3(F) bu cümleyi aynen ister.
            Paragraph(
                title: "At your own risk",
                text: "YOUR USE OF THIS REAL TIME ROUTE GUIDANCE APPLICATION IS AT YOUR SOLE RISK. LOCATION DATA MAY NOT BE ACCURATE."
            ),
            Paragraph(title: "Not for emergencies", text: "Enlem is not designed for emergency services, vehicle control or any use where an error could cause harm."),
            Paragraph(title: "Map data", text: "Maps, traffic and travel times are provided by Apple and can be incomplete or out of date. Tap Legal on the map to see the data sources.")
        ]
        }
    }
}
