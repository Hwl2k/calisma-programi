#if canImport(CoreGraphics)
import CoreGraphics
#endif
import Foundation

/// Süre balonunun ekrandaki yeri. Balonun sivri köşesi yola değer; gövdesi yolu, işaretleri,
/// düğmeleri ve diğer balonları örtmez.
public enum BalloonLayout {
    /// Balonun yola değen köşesi
    public enum Corner: CaseIterable, Hashable, Sendable {
        case bottomLeft, bottomRight, topLeft, topRight

        /// Köşesi `tip` noktasında duran balonun kapladığı alan
        public func frame(tip: CGPoint, size: CGSize) -> CGRect {
            let x = self == .bottomLeft || self == .topLeft ? tip.x : tip.x - size.width
            let y = self == .topLeft || self == .topRight ? tip.y : tip.y - size.height
            return CGRect(origin: CGPoint(x: x, y: y), size: size)
        }
    }

    public struct Placement: Sendable {
        /// Yolun kaçıncı noktası
        public var index: Int
        public var corner: Corner
        public var frame: CGRect
    }

    /// - Parameters:
    ///   - line: balonun yolu, ekranda eşit aralıklı noktalar
    ///   - others: diğer yolların noktaları; balon ortak yolda durmaz, çünkü hangi yolu anlattığı belli olmaz
    ///   - area: balonun içinde kalacağı alan
    ///   - obstacles: üstüne binilmeyecek yerler
    /// - Returns: Uygun yer yoksa nil.
    public static func place(
        size: CGSize, along line: [CGPoint], others: [CGPoint], in area: CGRect, avoiding obstacles: [CGRect]
    ) -> Placement? {
        let middle = Double(line.count - 1) / 2
        var best: (score: Double, placement: Placement)?
        for (index, tip) in line.enumerated() where area.contains(tip) {
            let nearest = others.map { Double(hypot($0.x - tip.x, $0.y - tip.y)) }.min() ?? .infinity
            let crowding = max(0, 28 - nearest) * 2
            let offCenter = abs(Double(index) - middle) / max(middle, 1)
            let base = crowding + offCenter * 6
            if let best, base >= best.score { continue }
            for corner in Corner.allCases {
                let frame = corner.frame(tip: tip, size: size)
                guard area.contains(frame), !obstacles.contains(where: frame.intersects) else { continue }
                let covered = (line + others).count { frame.contains($0) }
                let score = base + Double(covered) * 3
                if score < best?.score ?? .infinity {
                    best = (score, Placement(index: index, corner: corner, frame: frame))
                }
            }
        }
        return best?.placement
    }
}
