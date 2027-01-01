import EnlemCore
import Observation
import SwiftUI
import UserNotifications

/// Süren bir toplu taşıma yolculuğu: hangi bölümdeyiz, kaç durak kaldı, ne zaman inilecek?
@Observable
final class TransitSession {
    let plan: TransitPlan
    let destination: Place
    private(set) var legIndex = 0
    private(set) var stopsLeft: Int?
    private(set) var hasArrived = false

    @ObservationIgnored private var follower: TransitFollower
    @ObservationIgnored private let voice = VoiceGuide(languageCode: TripText.voiceLanguage)
    @ObservationIgnored private let name: String

    init(plan: TransitPlan, destination: Place, isMuted: Bool, name: String) {
        self.plan = plan
        self.destination = destination
        self.name = name
        follower = TransitFollower(plan: plan)
        stopsLeft = follower.stopsLeft
        voice.isMuted = isMuted
    }

    func start() {
        // Telefon cepteyken de haber verebilmek için
        Task { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) }
    }

    func stop() { voice.stop() }

    /// Şu anki ya da sıradaki binilecek hat
    var nextRide: TransitPlan.Leg? { plan.legs.dropFirst(legIndex).first { $0.vehicle != .walk } }

    func move(to here: Coordinate) {
        guard !hasArrived else { return }
        let events = follower.update(here)
        if legIndex != follower.legIndex { legIndex = follower.legIndex }
        if stopsLeft != follower.stopsLeft { stopsLeft = follower.stopsLeft }
        for event in events {
            switch event {
            case let .alightNext(leg): tell(String(localized: "Next stop: \(plan.legs[leg].to.name). Get ready to get off."))
            case let .alightNow(leg): tell(String(localized: "Get off here: \(plan.legs[leg].to.name)."))
            case .arrived:
                hasArrived = true
                tell(String(localized: "You have arrived"))
            }
        }
    }

    private func tell(_ text: String) {
        voice.say(name.isEmpty ? text : name + ", " + text, calmly: true)
        UINotificationFeedbackGenerator().notificationOccurred(.warning)
        guard UIApplication.shared.applicationState != .active else { return }
        let message = UNMutableNotificationContent()
        message.title = text
        message.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: UUID().uuidString, content: message, trigger: nil))
    }
}

extension TransitPlan.Leg {
    /// Hattın rengi; servis vermezse aracın türüne göre
    var lineColor: String {
        if let color { return color }
        return switch vehicle {
        case .walk: "2f6fe0"
        case .bus: "B5651D"
        case .tram: "C2185B"
        case .metro: "1F8A4C"
        case .rail: "5A6478"
        case .ferry: "1F6FB5"
        case .cable, .other: "7A5AF0"
        }
    }

    var symbol: String {
        switch vehicle {
        case .walk: "figure.walk"
        case .bus: "bus.fill"
        case .tram: "tram.fill"
        case .metro: "tram.fill.tunnel"
        case .rail: "train.side.front.car"
        case .ferry: "ferry.fill"
        case .cable: "cablecar.fill"
        case .other: "bus.fill"
        }
    }

    var title: String {
        if let line { return line }
        return switch vehicle {
        case .walk: String(localized: "Walk")
        case .bus: String(localized: "Bus")
        case .tram: String(localized: "Tram")
        case .metro: String(localized: "Metro")
        case .rail: String(localized: "Train")
        case .ferry: String(localized: "Ferry")
        case .cable: String(localized: "Cable car")
        case .other: String(localized: "Transit")
        }
    }
}
