import EnlemCore
import SwiftUI

/// Yolculuk bitince açılan özet: süre, yol, hız ve durarak geçen zaman.
struct TripSummaryPanel: View {
    let trip: TripRecord
    @Environment(AppModel.self) private var model
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Sayılar sıfırdan gerçek değerlerine yuvarlanır, çubuk dolar.
    @State private var isShown = false

    var body: some View {
        let text = TripText.current
        VStack(spacing: 0) {
            PanelHeader(title: trip.destination, subtitle: times, symbol: trip.hasArrived ? "checkmark" : "flag.fill")
            ScrollView {
                VStack(spacing: 14) {
                    HStack(alignment: .center, spacing: 12) {
                        MeasureText(parts: text.duration(isShown ? trip.duration : 0))
                            .foregroundStyle(Color.ink)
                        Spacer(minLength: 0)
                        if let comparison { Text(verbatim: comparison).modifier(Pill(color: .inkSecondary)) }
                    }
                    HStack(spacing: 10) {
                        stat("Distance", text.distance(isShown ? trip.distance : 0))
                        stat("Average", text.speed(isShown ? trip.averageSpeed : 0))
                        stat("Top speed", text.speed(isShown ? trip.topSpeed : 0))
                    }
                    movement
                }
                .padding(.horizontal, Metrics.edge)
                .padding(.bottom, 12)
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

    private func stat(_ title: LocalizedStringKey, _ value: Measure) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.note).foregroundStyle(Color.inkSecondary).lineLimit(1).minimumScaleFactor(0.7)
            MeasureText(parts: [value], font: .figure, unitFont: .note).foregroundStyle(Color.ink)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
        .accessibilityElement(children: .combine)
    }

    /// Yolda ve durarak geçen sürenin payı
    private var movement: some View {
        let share = trip.duration > 0 ? 1 - trip.stopped / trip.duration : 1
        return VStack(spacing: 10) {
            GeometryReader { area in
                Capsule().fill(Color.surfacePressed)
                    .overlay(alignment: .leading) {
                        Capsule().fill(Color.routeLine).frame(width: area.size.width * (isShown ? share : 0))
                    }
            }
            .frame(height: 6)
            .accessibilityHidden(true)
            HStack {
                Text("Moving \(TripText.current.durationText(trip.duration - trip.stopped))")
                Spacer()
                if trip.stopped >= 30 { Text("Stopped \(TripText.current.durationText(trip.stopped))") }
            }
            .font(.note).monospacedDigit().foregroundStyle(Color.inkSecondary)
        }
        .padding(14)
        .card()
    }
}

/// Ana ekrandaki geçmiş: bu haftanın toplamı ve son yolculuklar
struct TripHistory: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let week = model.trips.thisWeek, text = TripText.current
        VStack(spacing: 6) {
            HStack {
                SectionTitle("Trips")
                Button { model.trips.edit { $0.clear() } } label: {
                    Text("Clear").font(.note).foregroundStyle(Color.inkSecondary)
                        .padding(.vertical, 12).padding(.leading, 20).contentShape(.rect)
                }
                .buttonStyle(RowButtonStyle())
            }
            if week.count > 0 {
                HStack(alignment: .firstTextBaseline) {
                    Text("This week").font(.detail).foregroundStyle(Color.inkSecondary)
                    Spacer()
                    Text(verbatim: text.distance(week.distance).text + " · " + text.durationText(week.duration))
                        .font(.row).monospacedDigit().foregroundStyle(Color.ink)
                }
                .padding(16)
                .card()
                .accessibilityElement(children: .combine)
            }
            ForEach(model.trips.log.trips.prefix(4)) { trip in
                Button { model.showTrip(trip) } label: {
                    PlaceRow(
                        symbol: "point.topleft.down.to.point.bottomright.curvepath", tone: .neutral, title: trip.destination,
                        subtitle: trip.start.formatted(.dateTime.day().month().hour().minute()) + " · " + text.durationText(trip.duration),
                        trailing: text.distance(trip.distance).text
                    )
                }
                .buttonStyle(RowButtonStyle())
            }
        }
    }
}
