import EnlemCore
import SwiftUI

/// Yol sonu: kaç kilometre, ne kadar sürdü, bu ay toplam ne yapıldı.
struct TripSummaryPanel: View {
    let trip: TripRecord
    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Sayılar sıfırdan gerçek değerlerine yuvarlanır.
    @State private var isShown = false

    var body: some View {
        let text = TripText.current, month = model.trips.thisMonth, distance = text.distance(isShown ? trip.distance : 0)
        VStack(spacing: 0) {
            HStack(spacing: 14) {
                Image(systemName: trip.hasArrived ? "checkmark" : "flag.fill")
                    .font(.system(size: 21, weight: .bold)).foregroundStyle(Color.onAction)
                    .frame(width: 54, height: 54).background(Color.action, in: .circle)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 1) {
                    Text(trip.hasArrived ? "You made it" : "Trip ended").font(.heading).foregroundStyle(Color.ink)
                    Text(verbatim: trip.destination + ", " + times).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, Metrics.edge)
            .padding(.top, 26)
            ScrollView {
                VStack(spacing: 16) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(verbatim: distance.value).font(.system(size: 62, weight: .bold)).contentTransition(.numericText())
                        Text(verbatim: distance.unit).font(.system(size: 26, weight: .bold))
                        Spacer(minLength: 0)
                        if let comparison { Text(verbatim: comparison).modifier(Pill(color: .inkSecondary)) }
                    }
                    .monospacedDigit()
                    .foregroundStyle(Color.ink)
                    HStack(spacing: 10) {
                        stat("Duration", text.durationText(trip.duration))
                        stat("Average", text.speed(trip.averageSpeed).text)
                        stat("Stopped", trip.stopped < 30 ? "0" : text.durationText(trip.stopped))
                    }
                    Rectangle().fill(Color.hairline).frame(height: 1)
                    HStack {
                        VStack(alignment: .leading, spacing: 1) {
                            Text("This month").font(.button).foregroundStyle(Color.ink)
                            Text("\(month.count) trips").font(.detail).foregroundStyle(Color.inkSecondary)
                        }
                        Spacer()
                        Text(verbatim: text.distance(month.distance).text).font(.figure).foregroundStyle(Color.ink)
                    }
                    .accessibilityElement(children: .combine)
                    if model.library.library.parked?.name == trip.destination {
                        HStack(spacing: 14) {
                            SymbolTile(symbol: "parkingsign", size: 48)
                            VStack(alignment: .leading, spacing: 1) {
                                Text("Your car's spot is saved").font(.button).foregroundStyle(Color.ink)
                                Text("I'll walk you back to it").font(.detail).foregroundStyle(Color.inkSecondary)
                            }
                            Spacer(minLength: 0)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(.horizontal, Metrics.edge)
                .padding(.vertical, 10)
            }
            .scrollIndicators(.hidden)
            .scrollBounceBehavior(.basedOnSize)
            Button("Done") { model.back() }
                .buttonStyle(PrimaryButtonStyle())
                .accessibilityIdentifier("summary-done")
                .padding(.horizontal, Metrics.edge)
                .padding(.bottom, 8)
        }
        .sensoryFeedback(.success, trigger: isShown)
        .onAppear {
            withAnimation(reduceMotion ? nil : .smooth(duration: 0.9).delay(0.2)) { isShown = true }
        }
    }

    private var times: String {
        let day = Calendar.current.isDateInToday(trip.start) ? "" : trip.start.formatted(.dateTime.day().month(.wide)) + " · "
        return day + TripText.clock(trip.start) + " – " + TripText.clock(trip.end)
    }

    private var comparison: String? {
        guard let delay = trip.delay else { return nil }
        let amount = TripText.current.durationText(abs(delay))
        if abs(delay) < 60 { return String(localized: "Right on time") }
        return delay < 0 ? String(localized: "\(amount) faster than planned") : String(localized: "\(amount) longer than planned")
    }

    private func stat(_ title: LocalizedStringKey, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.detail).foregroundStyle(Color.inkSecondary)
            Text(verbatim: value).font(.button).monospacedDigit().foregroundStyle(Color.ink)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
        .accessibilityElement(children: .combine)
    }
}

/// Ana ekrandaki geçmiş: bu ayın toplamı ve son yolculuklar
struct TripHistory: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let month = model.trips.thisMonth, text = TripText.current
        VStack(spacing: 6) {
            HStack {
                SectionTitle("Trips")
                Button { model.trips.edit { $0.clear() } } label: {
                    Text("Clear").font(.note).foregroundStyle(Color.inkSecondary)
                        .padding(.vertical, 12).padding(.leading, 20).contentShape(.rect)
                }
                .buttonStyle(RowButtonStyle())
            }
            if month.count > 0 {
                HStack(alignment: .firstTextBaseline) {
                    Text("This month").font(.detail).foregroundStyle(Color.inkSecondary)
                    Spacer()
                    Text(verbatim: text.distance(month.distance).text + " · " + text.durationText(month.duration))
                        .font(.row).monospacedDigit().foregroundStyle(Color.ink)
                }
                .padding(16)
                .card()
                .accessibilityElement(children: .combine)
            }
            ForEach(model.trips.log.trips.prefix(4)) { trip in
                Button { model.showTrip(trip) } label: {
                    PlaceRow(
                        symbol: "point.topleft.down.to.point.bottomright.curvepath", title: trip.destination,
                        subtitle: trip.start.formatted(.dateTime.day().month().hour().minute()) + " · " + text.durationText(trip.duration),
                        trailing: text.distance(trip.distance).text
                    )
                }
                .buttonStyle(RowButtonStyle())
            }
        }
    }
}
