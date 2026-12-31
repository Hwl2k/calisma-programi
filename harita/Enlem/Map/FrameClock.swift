import os
import QuartzCore
import UIKit

/// Ekranın çizim ritmi. Her karede bir kez çağırır; durdurulunca hiçbir iş yapmaz.
final class FrameClock: NSObject {
    /// Karenin ekrana geleceği an (saniye)
    var onFrame: ((TimeInterval) -> Void)?
    private var link: CADisplayLink?
    #if DEBUG
    private var meter = FrameMeter()
    #endif

    func start() {
        guard link == nil else { return }
        // CADisplayLink hedefini güçlü tutar; aradaki vekil, saatin sızmasını önler.
        let link = CADisplayLink(target: Relay(self), selector: #selector(Relay.tick(_:)))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 60, preferred: 60)
        link.add(to: .main, forMode: .common)
        self.link = link
    }

    func stop() {
        link?.invalidate()
        link = nil
        #if DEBUG
        meter.report()
        #endif
    }

    private func tick(_ link: CADisplayLink) {
        #if DEBUG
        let start = CACurrentMediaTime()
        onFrame?(link.targetTimestamp)
        meter.add(work: CACurrentMediaTime() - start)
        #else
        onFrame?(link.targetTimestamp)
        #endif
    }

    private final class Relay: NSObject {
        weak var clock: FrameClock?
        init(_ clock: FrameClock) { self.clock = clock }

        @objc func tick(_ link: CADisplayLink) {
            guard let clock else { return link.invalidate() }
            clock.tick(link)
        }
    }
}

#if DEBUG
/// Kare başına kendi işimizin süresi. 60 fps için bütçe 16,6 ms'dir; sonuç "kare" günlüğüne yazılır.
private struct FrameMeter {
    private var count = 0
    private var total = 0.0
    private var worst = 0.0
    private var heavy = 0

    mutating func add(work: Double) {
        count += 1
        total += work
        worst = max(worst, work)
        if work > 0.004 { heavy += 1 }
    }

    mutating func report() {
        if count > 60 {
            Logger(subsystem: "Enlem", category: "kare").notice("""
            KARE \(count) kare, ortalama \(total / Double(count) * 1000, format: .fixed(precision: 2)) ms, \
            en uzun \(worst * 1000, format: .fixed(precision: 1)) ms, 4 ms'yi aşan \(heavy)
            """)
        }
        self = FrameMeter()
    }
}
#endif
