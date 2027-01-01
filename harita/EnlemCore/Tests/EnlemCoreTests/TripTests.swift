import Foundation
import Testing
@testable import EnlemCore

struct TripTests {
    private let start = Date(timeIntervalSince1970: 1_800_000_000)

    private func sample(_ second: Int, speed: Double, accuracy: Double = 5) -> LocationSample {
        LocationSample(coordinate: Coordinate(latitude: 41, longitude: 29), accuracy: accuracy, speed: speed, time: Double(second))
    }

    @Test func özetHızdanVeDurmalardanÇıkar() throws {
        var recorder = TripRecorder(start: start, planned: 90)
        for second in 0...60 { recorder.ingest(sample(second, speed: 10)) }
        for second in 61...100 { recorder.ingest(sample(second, speed: 0)) }
        let trip = try #require(recorder.record(to: "Kadıköy", at: start.addingTimeInterval(100), hasArrived: true))
        #expect(abs(trip.distance - 605) < 1)
        #expect(trip.stopped == 40)
        #expect(trip.topSpeed == 10)
        #expect(abs(trip.averageSpeed - 6.05) < 0.02)
        #expect(trip.delay == 10)
    }

    @Test func kısaVeHatalıÖlçümlerKaydedilmez() {
        var recorder = TripRecorder(start: start, planned: 90)
        recorder.ingest(sample(0, speed: 10))
        recorder.ingest(sample(1, speed: 90, accuracy: 300))
        recorder.ingest(sample(2, speed: 10))
        #expect(recorder.topSpeed == 10)
        #expect(recorder.record(to: "Kadıköy", at: start, hasArrived: false) == nil)
    }

    @Test func günlükSonHaftayıToplar() {
        var log = TripLog()
        for day in [20.0, 3, 1] {
            let begin = start.addingTimeInterval(-day * 86_400)
            log.add(TripRecord(
                destination: "\(Int(day))", start: begin, end: begin.addingTimeInterval(600), distance: 5000,
                stopped: 60, topSpeed: 20, planned: 500, hasArrived: day == 1
            ))
        }
        #expect(log.trips.map(\.destination) == ["1", "3", "20"])
        #expect(log.trips[1].delay == nil)
        let total = log.total(since: start.addingTimeInterval(-7 * 86_400))
        #expect(total == TripLog.Total(count: 2, distance: 10_000, duration: 1200))
    }

    @Test func kısaltmalarAçıkOkunur() {
        let tr = TripText(language: .turkish)
        #expect(tr.spoken("Barbaros Blv. yönünde sağa dönün") == "Barbaros Bulvarı yönünde sağa dönün")
        #expect(tr.spoken("Büyükdere Cd. istikametinde ilerleyin") == "Büyükdere Caddesi istikametinde ilerleyin")
        #expect(tr.spoken("Ecza Sk.") == "Ecza Sokağı")
        #expect(tr.spoken("1453. Sk. üzerinden devam edin") == "1453. Sokak üzerinden devam edin")
        #expect(tr.spoken("D-100 / O-4 yönünde") == "D 100, O 4 yönünde")
        #expect(tr.spoken("Skala Caddesi") == "Skala Caddesi")
        #expect(TripText(language: .english).spoken("Turn right onto Main St.") == "Turn right onto Main St.")
    }

    @Test func konuşmaDoğaldır() {
        let tr = TripText(language: .turkish)
        #expect(tr.spokenDuration(25 * 60) == "25 dakika")
        #expect(tr.spokenDuration(65 * 60) == "1 saat 5 dakika")
        #expect(tr.departure(distance: 14_000, duration: 1500) == "Yolumuz 14 kilometre, yaklaşık 25 dakika sürecek. İyi yolculuklar.")
        #expect(tr.announcement("Sağa dönün", stage: .now, distance: 20, then: "Sola dönün") == "Sağa dönün, ardından sola dönün")
        #expect(tr.speed(25) == Measure(value: "90", unit: "km/sa"))
    }
}
