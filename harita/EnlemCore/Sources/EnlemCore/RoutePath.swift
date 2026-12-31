import Foundation

/// Rotanın çizgisi. Başlangıçtan uzaklığa göre konum ve yön verir; bir GPS noktasını çizgiye oturtur.
public struct RoutePath: Hashable, Sendable {
    public let coordinates: [Coordinate]
    /// Her noktanın rota başına uzaklığı (metre); artan sıradadır.
    public let offsets: [Double]

    public var length: Double { offsets.last ?? 0 }

    public init(_ points: [Coordinate]) {
        var coordinates: [Coordinate] = []
        var offsets: [Double] = []
        coordinates.reserveCapacity(points.count)
        offsets.reserveCapacity(points.count)
        for point in points {
            guard let last = coordinates.last else {
                coordinates.append(point)
                offsets.append(0)
                continue
            }
            let step = last.distance(to: point)
            guard step > 0.01 else { continue }   // üst üste binen noktalar yön hesabını bozar
            coordinates.append(point)
            offsets.append(offsets[offsets.count - 1] + step)
        }
        self.coordinates = coordinates
        self.offsets = offsets
    }

    /// Rota başından `distance` metre ilerideki nokta. Sınırların dışı uçlara sabitlenir.
    public func coordinate(at distance: Double) -> Coordinate {
        guard let first = coordinates.first, let last = coordinates.last else {
            return Coordinate(latitude: 0, longitude: 0)
        }
        if distance <= 0 { return first }
        if distance >= length { return last }
        let i = segment(containing: distance)
        let span = offsets[i + 1] - offsets[i]
        return coordinates[i].interpolated(to: coordinates[i + 1], fraction: (distance - offsets[i]) / span)
    }

    /// Verilen noktada rotanın gittiği yön. `ahead` metre ileriye bakarak küçük kırıklıkları yumuşatır.
    public func bearing(at distance: Double, ahead: Double = 18) -> Double {
        guard length > 0 else { return 0 }
        let start = min(max(0, distance), max(0, length - ahead))
        let a = coordinate(at: start), b = coordinate(at: min(length, start + ahead))
        return a.bearing(to: b)
    }

    public struct Projection: Hashable, Sendable {
        /// Rota başından uzaklık (metre)
        public var offset: Double
        /// Çizgiye dik uzaklık (metre)
        public var lateral: Double
        public var coordinate: Coordinate
    }

    /// Noktanın çizgi üzerindeki en yakın izdüşümü. `range` verilirse yalnızca o aralıkta arar.
    public func project(_ point: Coordinate, in range: ClosedRange<Double>? = nil) -> Projection? {
        guard coordinates.count > 1 else { return nil }
        let first = range.map { segment(containing: max(0, $0.lowerBound)) } ?? 0
        let last = range.map { segment(containing: min(length, max(0, $0.upperBound))) } ?? coordinates.count - 2
        guard first <= last else { return nil }

        // Noktanın çevresinde düzlem yaklaşımı: şehir ölçeğinde hatası santimetreler düzeyindedir.
        let metersPerDegree = Coordinate.earthRadius * .pi / 180
        let kx = metersPerDegree * cos(point.latitude * .pi / 180), ky = metersPerDegree
        var best = (square: Double.infinity, index: first, fraction: 0.0)
        for i in first...last {
            let a = coordinates[i], b = coordinates[i + 1]
            let ax = (a.longitude - point.longitude) * kx, ay = (a.latitude - point.latitude) * ky
            let dx = (b.longitude - a.longitude) * kx, dy = (b.latitude - a.latitude) * ky
            let lengthSquare = dx * dx + dy * dy
            let t = lengthSquare > 0 ? min(1, max(0, -(ax * dx + ay * dy) / lengthSquare)) : 0
            let px = ax + t * dx, py = ay + t * dy
            let square = px * px + py * py
            if square < best.square { best = (square, i, t) }
        }
        let i = best.index
        return Projection(
            offset: offsets[i] + (offsets[i + 1] - offsets[i]) * best.fraction,
            lateral: best.square.squareRoot(),
            coordinate: coordinates[i].interpolated(to: coordinates[i + 1], fraction: best.fraction)
        )
    }

    /// Süre balonunun duracağı yer: orta bölümde, diğer rotalardan en uzak nokta.
    public func distinctPoint(from others: [RoutePath]) -> Coordinate {
        let candidates = stride(from: 0.25, through: 0.75, by: 0.05).map { coordinate(at: length * $0) }
        guard !others.isEmpty else { return coordinate(at: length / 2) }
        let scored = candidates.map { point in
            (point, others.compactMap { $0.project(point)?.lateral }.min() ?? 0)
        }
        return scored.max { $0.1 < $1.1 }?.0 ?? coordinate(at: length / 2)
    }

    /// Diğer yoldan ayrılan parçalar. İki seçeneğin birlikte gittiği yol atılır; her parça
    /// ayrıldığı ve yeniden birleştiği noktaya değer.
    public func parts(apartFrom other: RoutePath) -> [[Coordinate]] {
        guard let origin = coordinates.first, length > 0 else { return [] }
        // Diğer yolun geçtiği kareler işaretlenir. Uzun rotada noktaları tek tek
        // karşılaştırmaktan yüzlerce kat hızlıdır.
        let size = 20.0, step = 10.0
        let ky = Coordinate.earthRadius * .pi / 180 / size, kx = ky * cos(origin.latitude * .pi / 180)
        func cell(_ point: Coordinate) -> SIMD2<Int> {
            SIMD2(Int((point.longitude * kx).rounded(.down)), Int((point.latitude * ky).rounded(.down)))
        }
        var taken = Set<SIMD2<Int>>()
        for distance in stride(from: 0, through: other.length, by: step) {
            let center = cell(other.coordinate(at: distance))
            for dx in -1...1 { for dy in -1...1 { taken.insert(center &+ SIMD2(dx, dy)) } }
        }

        var parts: [[Coordinate]] = []
        var start: Double?
        func close(at end: Double) {
            // Kısacık ayrılıklar yol ayrımı değil, çizim farkıdır.
            if let start, end - start > 80 { parts.append(slice(from: start - step, to: end)) }
            start = nil
        }
        for distance in stride(from: 0, through: length, by: step) {
            if taken.contains(cell(coordinate(at: distance))) { close(at: distance) } else if start == nil { start = distance }
        }
        close(at: length)
        return parts
    }

    private func slice(from start: Double, to end: Double) -> [Coordinate] {
        let start = max(0, start), end = min(length, end)
        let first = segment(containing: start) + 1, last = segment(containing: end)
        return [coordinate(at: start)] + (first <= last ? coordinates[first...last] : []) + [coordinate(at: end)]
    }

    /// `distance` uzaklığını içeren parçanın başlangıç sırası (ikili arama).
    private func segment(containing distance: Double) -> Int {
        var low = 0, high = offsets.count - 1
        while low < high {
            let middle = (low + high + 1) / 2
            if offsets[middle] <= distance { low = middle } else { high = middle - 1 }
        }
        return min(low, max(0, coordinates.count - 2))
    }
}
