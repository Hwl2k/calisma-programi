import EnlemCore
import Foundation
import Observation

/// Geçmiş yolculukların özetleri. Yerlerden ayrı bir dosyada, yalnızca telefonda durur.
@Observable
final class TripStore {
    private(set) var log: TripLog

    @ObservationIgnored private let file: URL
    @ObservationIgnored private var saving: Task<Void, Never>?

    init(file: URL) {
        self.file = file
        log = (try? JSONDecoder().decode(TripLog.self, from: Data(contentsOf: file))) ?? TripLog()
    }

    func edit(_ change: (inout TripLog) -> Void) {
        change(&log)
        let previous = saving, file = file, log = log
        saving = Task {
            await previous?.value
            await DiskFile.write(log, to: file)
        }
    }

    /// Takvimdeki bu haftanın toplamı
    var thisWeek: TripLog.Total {
        log.total(since: Calendar.current.dateInterval(of: .weekOfYear, for: .now)?.start ?? .distantPast)
    }
}
