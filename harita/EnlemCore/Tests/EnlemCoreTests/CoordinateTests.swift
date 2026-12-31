import Testing
@testable import EnlemCore

@Test func coordinateRoundTrips() {
    let c = Coordinate(latitude: 41.0790, longitude: 29.0110)
    #expect(c == Coordinate(latitude: 41.0790, longitude: 29.0110))
}
