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
                text: "Walt has no account, no ads and no tracking. We run no server, so nothing you do in the app reaches us."
            ),
            Paragraph(
                title: "Your location",
                text: "Your location is used on this iPhone to show you on the map, measure traffic and guide you. During navigation it keeps working while the screen is locked, and stops when you end the trip. You can turn it off at any time in Settings."
            ),
            Paragraph(
                title: "Map services",
                text: "The map comes from OpenFreeMap, search from Photon, routes from the OpenStreetMap routing service, transit from Transitous and speed cameras from Overpass. If you add a TomTom key, live traffic, crashes and driving routes come from TomTom. These services receive what you search for, the start and end points and the area you look at, without your name or any account."
            ),
            Paragraph(
                title: "Saved places",
                text: "Home, Work, favorites, recent places, your parking spot, the things you mark on the road and trip summaries are kept only in the app's storage on this iPhone and in your own device backup. A summary holds the destination, time, distance and speed, never the path you took. Deleting the app deletes them."
            )
        ]
        case .terms: [
            Paragraph(title: "Drive safely", text: "Set your route before you leave and keep your eyes on the road. Traffic signs, the police and actual road conditions always come before the app."),
            // Apple Developer Program lisansı madde 3.3.3(F) bu cümleyi aynen ister.
            Paragraph(
                title: "At your own risk",
                text: "YOUR USE OF THIS REAL TIME ROUTE GUIDANCE APPLICATION IS AT YOUR SOLE RISK. LOCATION DATA MAY NOT BE ACCURATE."
            ),
            Paragraph(title: "Not for emergencies", text: "Walt is not designed for emergency services, vehicle control or any use where an error could cause harm."),
            Paragraph(title: "Map data", text: "Map data © OpenStreetMap contributors, map design based on OpenMapTiles. Maps, travel times, timetables, traffic and road alerts can be incomplete or out of date.")
        ]
        }
    }
}
