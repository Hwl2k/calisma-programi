import EnlemCore
import Observation
import SwiftUI

/// Yoldaki uyarılar: TomTom'un canlı olayları, OpenStreetMap'teki hız kameraları ve kullanıcının kendi işaretleri.
@Observable
final class AlertService {
    private(set) var reports: [RoadAlert]

    @ObservationIgnored private var log: ReportLog
    @ObservationIgnored private let file: URL
    @ObservationIgnored private let preferences: Preferences
    @ObservationIgnored private var saving: Task<Void, Never>?

    init(file: URL, preferences: Preferences) {
        self.file = file
        self.preferences = preferences
        log = (try? JSONDecoder().decode(ReportLog.self, from: Data(contentsOf: file))) ?? ReportLog()
        reports = log.current()
    }

    func report(_ kind: RoadAlert.Kind, at coordinate: Coordinate) {
        edit { $0.add(kind, at: coordinate) }
    }

    func remove(_ alert: RoadAlert) {
        edit { $0.remove(alert.id) }
    }

    private func edit(_ change: (inout ReportLog) -> Void) {
        change(&log)
        reports = log.current()
        let previous = saving, file = file, log = log
        saving = Task {
            await previous?.value
            await DiskFile.write(log, to: file)
        }
    }

    /// Önümüzdeki elli kilometredeki uyarılar
    func alerts(along path: RoutePath, from traveled: Double) async -> [RoadAlert] {
        let end = min(path.length, traveled + 50_000)
        let points = (0...40).map { path.coordinate(at: traveled + (end - traveled) * Double($0) / 40) }
        let margin = 0.01
        let south = (points.map(\.latitude).min() ?? 0) - margin, north = (points.map(\.latitude).max() ?? 0) + margin
        let west = (points.map(\.longitude).min() ?? 0) - margin, east = (points.map(\.longitude).max() ?? 0) + margin
        async let cameras = try? Web.load(SpeedCameras.url(south: south, west: west, north: north, east: east)) { try SpeedCameras.alerts(from: $0) }
        var incidents: [RoadAlert] = []
        if let key = preferences.trafficKey {
            let url = TrafficIncidents.url(south: south, west: west, north: north, east: east, key: key, language: TripText.current.language)
            incidents = (try? await Web.load(url) { try TrafficIncidents.alerts(from: $0) }) ?? []
        }
        return incidents + (await cameras ?? [])
    }
}

extension RoadAlert.Kind {
    var symbol: String {
        switch self {
        case .crash: "exclamationmark.triangle.fill"
        case .police: "shield.fill"
        case .camera: "camera.fill"
        case .works: "cone.fill"
        case .closed: "minus.circle.fill"
        case .jam: "car.2.fill"
        case .hazard: "exclamationmark"
        }
    }

    var uiColor: UIColor {
        switch self {
        case .crash, .closed: .alertRed
        case .police: .here
        case .camera: .alertPurple
        case .works, .jam, .hazard: .alertAmber
        }
    }

    var color: Color { Color(uiColor: uiColor) }

    var title: String {
        switch self {
        case .crash: String(localized: "Crash")
        case .police: String(localized: "Police")
        case .camera: String(localized: "Speed camera")
        case .works: String(localized: "Roadworks")
        case .closed: String(localized: "Road closed")
        case .jam: String(localized: "Traffic jam")
        case .hazard: String(localized: "Hazard")
        }
    }
}
