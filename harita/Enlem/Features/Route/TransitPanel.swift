import EnlemCore
import SwiftUI

extension Color {
    /// "E0218A"
    init(line hex: String) {
        let value = UInt32(hex, radix: 16) ?? 0x5A6478
        self.init(red: Double(value >> 16 & 0xFF) / 255, green: Double(value >> 8 & 0xFF) / 255, blue: Double(value & 0xFF) / 255)
    }

    /// Hat renginin üstünde okunan yazı
    static func ink(onLine hex: String) -> Color {
        let value = UInt32(hex, radix: 16) ?? 0
        let light = 0.299 * Double(value >> 16 & 0xFF) + 0.587 * Double(value >> 8 & 0xFF) + 0.114 * Double(value & 0xFF)
        return light > 160 ? .black : .white
    }
}

/// Hattın renkli etiketi
struct LineBadge: View {
    let leg: TransitPlan.Leg

    var body: some View {
        Text(verbatim: leg.title)
            .font(.system(.subheadline, weight: .bold))
            .foregroundStyle(Color.ink(onLine: leg.lineColor))
            .lineLimit(1)
            .padding(.horizontal, 10)
            .frame(minHeight: 30)
            .background(Color(line: leg.lineColor), in: .rect(cornerRadius: 8, style: .continuous))
    }
}

/// Tek sefer seçeneği: süre, varış, binilecek hatlar
struct TransitOption: View {
    let plan: TransitPlan
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(verbatim: TripText.current.durationText(plan.duration)).font(.system(.title3, weight: .bold)).foregroundStyle(Color.ink)
                    Spacer()
                    Text(verbatim: TripText.clock(plan.end)).font(.figure).foregroundStyle(Color.ink)
                }
                .monospacedDigit()
                ScrollView(.horizontal) {
                    HStack(spacing: 7) {
                        ForEach(Array(plan.legs.enumerated()), id: \.offset) { index, leg in
                            if index > 0 { Image(systemName: "chevron.right").font(.system(size: 10, weight: .bold)).foregroundStyle(Color.inkTertiary) }
                            if leg.vehicle == .walk {
                                Image(systemName: "figure.walk").font(.system(size: 15, weight: .semibold)).foregroundStyle(Color.ink)
                            } else {
                                LineBadge(leg: leg)
                            }
                        }
                    }
                }
                .scrollIndicators(.hidden)
                .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
                Text(verbatim: detail).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .contentShape(.rect)
            .modifier(SelectionFrame(isSelected: isSelected))
        }
        .buttonStyle(RowButtonStyle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private var detail: String {
        guard let first = plan.rides.first else { return "" }
        let changes = plan.rides.dropFirst().map(\.from.name).filter { !$0.isEmpty }
        if changes.isEmpty { return String(localized: "Leaves at \(TripText.clock(first.start)) from \(first.from.name)") }
        return String(localized: "Change at \(changes.formatted(.list(type: .and)))")
    }
}

/// Sefer takibi: sıradaki araç, bölümler ve inişte haber
struct TransitPanel: View {
    let session: TransitSession
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(spacing: 0) {
            TimelineView(.periodic(from: .now, by: 15)) { time in header(at: time.date) }
                .padding(.horizontal, Metrics.edge)
                .padding(.top, 26)
                .padding(.bottom, 14)
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(Array(session.plan.legs.enumerated()), id: \.offset) { index, leg in row(leg, index) }
                    last
                }
                .padding(.horizontal, Metrics.edge)
                .padding(.bottom, 12)
            }
            .scrollIndicators(.hidden)
            if session.hasArrived {
                Button("Done") { model.endTransit() }
                    .buttonStyle(PrimaryButtonStyle())
                    .padding(.horizontal, Metrics.edge)
                    .padding(.bottom, 8)
            } else {
                Label("I'll tell you one stop before you get off", systemImage: "bell")
                    .font(.system(.subheadline, weight: .semibold))
                    .foregroundStyle(Color.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                    .padding(.horizontal, 16)
                    .frame(maxWidth: .infinity, minHeight: 50, alignment: .leading)
                    .card()
                    .padding(.horizontal, Metrics.edge)
                    .padding(.bottom, 8)
            }
        }
    }

    private func header(at now: Date) -> some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: title(at: now)).font(.system(.title, weight: .bold)).monospacedDigit().foregroundStyle(Color.ink)
                    .lineLimit(1).minimumScaleFactor(0.7)
                Text(verbatim: subtitle).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1)
            }
            .accessibilityElement(children: .combine)
            Spacer(minLength: 0)
            if let ride = session.nextRide { LineBadge(leg: ride) }
        }
    }

    private var isRiding: Bool {
        session.plan.legs.indices.contains(session.legIndex) && session.plan.legs[session.legIndex].vehicle != .walk
    }

    private func title(at now: Date) -> String {
        if session.hasArrived { return String(localized: "You have arrived") }
        guard let ride = session.nextRide else { return String(localized: "Walk to the end") }
        if isRiding, let left = session.stopsLeft, left < ride.stops.count { return String(localized: "\(left) stops left") }
        let wait = ride.start.timeIntervalSince(now)
        return wait < 45 ? String(localized: "Leaving now") : String(localized: "In \(TripText.current.durationText(wait))")
    }

    private var subtitle: String {
        guard let ride = session.nextRide else { return session.destination.name }
        return isRiding && session.stopsLeft ?? .max < ride.stops.count ? String(localized: "Get off at \(ride.to.name)") : ride.from.name
    }

    private func row(_ leg: TransitPlan.Leg, _ index: Int) -> some View {
        let isWalk = leg.vehicle == .walk
        let walk = String(localized: "Walk \(TripText.current.distance(leg.distance ?? leg.from.coordinate.distance(to: leg.to.coordinate)).text)")
        return stop(
            title: isWalk ? walk : String(localized: "\(leg.title), \(leg.stops.count) stops"),
            detail: isWalk ? (leg.to.name.isEmpty ? session.destination.name : leg.to.name) : String(localized: "Get off at \(leg.to.name)"),
            time: leg.start, color: isWalk ? .inkTertiary : Color(line: leg.lineColor), isPast: index < session.legIndex
        )
    }

    private var last: some View {
        stop(title: session.destination.name, detail: String(localized: "Arrival"), time: session.plan.end, color: nil, isPast: false)
    }

    private func stop(title: String, detail: String, time: Date, color: Color?, isPast: Bool) -> some View {
        HStack(alignment: .top, spacing: 16) {
            ZStack(alignment: .top) {
                if let color { color.frame(width: 6).padding(.top, 10) }
                Circle().fill(Color.surface).frame(width: 17, height: 17)
                    .overlay { Circle().strokeBorder(Color.ink, lineWidth: 3.5) }
                    .padding(.top, 3)
            }
            .frame(width: 18)
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
                Text(verbatim: title).font(.button).foregroundStyle(Color.ink).lineLimit(1)
                Text(verbatim: detail).font(.detail).foregroundStyle(Color.inkSecondary).lineLimit(1)
            }
            .padding(.bottom, 16)
            Spacer(minLength: 8)
            Text(verbatim: TripText.clock(time)).font(.button).monospacedDigit().foregroundStyle(Color.ink)
        }
        .fixedSize(horizontal: false, vertical: true)
        .opacity(isPast ? 0.45 : 1)
        .accessibilityElement(children: .combine)
    }
}
