#if canImport(CoreGraphics)
import CoreGraphics
#endif
import Foundation
import Testing
@testable import EnlemCore

@Suite struct BalloonTests {
    private let area = CGRect(x: 0, y: 0, width: 400, height: 400)
    private let size = CGSize(width: 90, height: 34)

    /// Yukarıdan aşağı inen, `x` konumundaki düz yol
    private func road(_ x: Double, from top: Double = 40, to bottom: Double = 360) -> [CGPoint] {
        (0..<41).map { CGPoint(x: x, y: top + (bottom - top) * Double($0) / 40) }
    }

    @Test func sivriKoseYolaDegerGovdeYoluOrtmez() throws {
        let line = road(200)
        let spot = try #require(BalloonLayout.place(size: size, along: line, others: [], in: area, avoiding: []))
        let tip = line[spot.index]
        #expect(tip.y > 150 && tip.y < 250)
        #expect(spot.frame.minX == tip.x || spot.frame.maxX == tip.x)
        #expect(line.count { spot.frame.insetBy(dx: 1, dy: 1).contains($0) } == 0)
    }

    @Test func ortakYoldaDurmaz() throws {
        // Üst yarısı ortak olan iki yol: balon ayrıldıktan sonraki yarıda olmalı.
        let shared = road(200, from: 40, to: 200)
        let left = shared + (1...40).map { CGPoint(x: 200 - Double($0) * 3, y: 200 + Double($0) * 4) }
        let right = shared + (1...40).map { CGPoint(x: 200 + Double($0) * 3, y: 200 + Double($0) * 4) }
        let spot = try #require(BalloonLayout.place(size: size, along: left, others: right, in: area, avoiding: []))
        #expect(left[spot.index].x < 185)
    }

    @Test func engellereVeDigerBalonlaraBinmez() throws {
        let obstacle = CGRect(x: 60, y: 120, width: 280, height: 160)
        let first = try #require(BalloonLayout.place(size: size, along: road(200), others: [], in: area, avoiding: [obstacle]))
        #expect(!first.frame.intersects(obstacle))
        let second = try #require(BalloonLayout.place(size: size, along: road(204), others: [], in: area, avoiding: [obstacle, first.frame]))
        #expect(!second.frame.intersects(first.frame))
        #expect(area.contains(second.frame))
    }

    @Test func yerYoksaGosterilmez() {
        #expect(BalloonLayout.place(size: size, along: road(900), others: [], in: area, avoiding: []) == nil)
        #expect(BalloonLayout.place(size: size, along: road(200), others: [], in: area, avoiding: [area]) == nil)
        #expect(BalloonLayout.place(size: size, along: [], others: [], in: area, avoiding: []) == nil)
    }
}
