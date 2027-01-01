import Foundation

/// Gece mi gündüz mü? Güneşin yüksekliğinden hesaplanır; internet gerekmez.
public enum Daylight {
    /// Güneş ufkun 4 derece altına inince harita geceye döner.
    public static func isNight(at place: Coordinate, _ date: Date) -> Bool {
        sunElevation(at: place, date) < -4
    }

    static func sunElevation(at place: Coordinate, _ date: Date) -> Double {
        let rad = Double.pi / 180
        let days = date.timeIntervalSince1970 / 86_400 - 10_957.5   // J2000
        let mean = (357.529 + 0.98560028 * days) * rad
        let longitude = (280.459 + 0.98564736 * days + 1.915 * sin(mean) + 0.020 * sin(2 * mean)) * rad
        let tilt = (23.439 - 0.00000036 * days) * rad
        let ascension = atan2(cos(tilt) * sin(longitude), cos(longitude))
        let declination = asin(sin(tilt) * sin(longitude))
        let sidereal = (280.46061837 + 360.98564736629 * days + place.longitude) * rad
        let hour = sidereal - ascension
        let lat = place.latitude * rad
        return asin(sin(lat) * sin(declination) + cos(lat) * cos(declination) * cos(hour)) / rad
    }
}
