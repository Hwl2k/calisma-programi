import EnlemCore
import Foundation
import Observation

/// Ev, İş, favoriler ve son gidilenler. Uygulamanın kendi klasöründe tek dosyada durur.
@Observable
final class LibraryStore {
    private(set) var library: PlaceLibrary

    @ObservationIgnored private let file: URL
    @ObservationIgnored private var saving: Task<Void, Never>?

    init(file: URL) {
        self.file = file
        library = (try? JSONDecoder().decode(PlaceLibrary.self, from: Data(contentsOf: file))) ?? PlaceLibrary()
    }

    func edit(_ change: (inout PlaceLibrary) -> Void) {
        var next = library
        change(&next)
        guard next != library else { return }
        library = next
        save(next)
    }

    /// Diske yazma arka planda yapılır; ardışık değişiklikler sırasını korur.
    private func save(_ library: PlaceLibrary) {
        let previous = saving
        let file = file
        saving = Task {
            await previous?.value
            await Self.write(library, to: file)
        }
    }

    @concurrent
    private static func write(_ library: PlaceLibrary, to file: URL) async {
        do {
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            let data = try JSONEncoder().encode(library)
            try data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch {
            assertionFailure("Yerler kaydedilemedi: \(error)")
        }
    }
}
