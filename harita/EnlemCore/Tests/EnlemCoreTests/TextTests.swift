import Foundation
import Testing
@testable import EnlemCore

@Suite struct TextTests {
    let tr = TripText(language: .turkish)
    let en = TripText(language: .english, usesMiles: true)

    @Test(arguments: [
        (3.0, "0 m"), (47, "50 m"), (184, "180 m"), (349, "350 m"), (980, "1000 m"), (996, "1 km"),
        (1240, "1,2 km"), (9960, "10 km"), (24_400, "24 km")
    ])
    func uzaklik(meters: Double, expected: String) {
        #expect(tr.distance(meters).text == expected)
    }

    @Test func milUzakligi() {
        #expect(en.distance(60).text == "200 ft")
        #expect(en.distance(2000).text == "1.2 mi")
    }

    @Test(arguments: [(10.0, "1 dk"), (89, "1 dk"), (1440, "24 dk"), (3600, "1 sa"), (4320, "1 sa 12 dk")])
    func sure(seconds: Double, expected: String) {
        #expect(tr.durationText(seconds) == expected)
    }

    @Test func cikisSirasi() {
        #expect(tr.exit(2) == "2. çıkış")
        #expect(tr.exit("K.12") == "Çıkış K.12" && en.exit("13S") == "Exit 13S")
        #expect([1, 2, 3, 4].map(en.exit) == ["1st exit", "2nd exit", "3rd exit", "4th exit"])
    }

    @Test func konusma() {
        #expect(tr.spokenDistance(340) == "300 metre")
        #expect(tr.spokenDistance(1480) == "1 buçuk kilometre")
        #expect(tr.spokenDistance(2040) == "2 kilometre")
        #expect(en.spokenDistance(1609) == "1 mile")
    }

    @Test func anons() {
        #expect(tr.announcement("Sağa dönün", stage: .prepare, distance: 300) == "300 metre sonra, sağa dönün")
        #expect(tr.announcement("İkinci çıkıştan çıkın", stage: .prepare, distance: 200) == "200 metre sonra, ikinci çıkıştan çıkın")
        #expect(tr.announcement("D100 yönünde ilerleyin", stage: .early, distance: 1000) == "1 kilometre sonra, D100 yönünde ilerleyin")
        #expect(tr.announcement("Sağa dönün", stage: .now, distance: 20) == "Sağa dönün")
        #expect(TripText(language: .english).announcement("Turn right", stage: .prepare, distance: 300) == "In 300 meters, turn right")
    }
}

@Suite struct LibraryTests {
    private func place(_ name: String, _ lat: Double = 41.0, phone: String? = nil) -> Place {
        Place(name: name, address: "", coordinate: Coordinate(latitude: lat, longitude: 29), phone: phone)
    }

    @Test func sonGidilenlerTekrarsizVeSinirli() {
        var library = PlaceLibrary()
        for i in 0..<30 { library.addRecent(place("Yer \(i)", 41 + Double(i) * 0.01)) }
        #expect(library.recents.count == PlaceLibrary.recentLimit)
        #expect(library.recents.first?.name == "Yer 29")
        library.addRecent(place("Yer 25", 41.25))
        #expect(library.recents.first?.name == "Yer 25")
        #expect(library.recents.filter { $0.name == "Yer 25" }.count == 1)
    }

    @Test func favoriAcKapa() {
        var library = PlaceLibrary()
        let cafe = place("Kahveci")
        library.toggleFavorite(cafe)
        #expect(library.isFavorite(cafe))
        library.toggleFavorite(cafe)
        #expect(library.favorites.isEmpty)
    }

    @Test func diskeTelefonYazilmaz() throws {
        var library = PlaceLibrary()
        library.set(place("Ev", phone: "+90 212 000 00 00"), as: .home)
        library.addRecent(place("Lokanta", 41.1, phone: "+90 212 111 11 11"))
        let data = try JSONEncoder().encode(library)
        #expect(!String(decoding: data, as: UTF8.self).contains("+90"))
        #expect(try JSONDecoder().decode(PlaceLibrary.self, from: data) == library)
    }
}
