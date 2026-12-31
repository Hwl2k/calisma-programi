# Deneme yaması: günlük satırları ve panel sürükleme seçenekleri. Yalnızca sunucuda uygulanır.
def sub(path, *pairs):
    s = open(path).read()
    for a, b in pairs:
        assert s.count(a) == 1, (path, s.count(a), a[:100])
        s = s.replace(a, b)
    open(path, 'w').write(s)

sub('Enlem/Services/LocationService.swift',
('import CoreLocation\n', 'import CoreLocation\nimport os\n\nnonisolated let lab = Logger(subsystem: "Enlem", category: "lab")\n'),
('        guard let location = locations.last, location.horizontalAccuracy >= 0 else { return }\n',
 '''        lab.notice("KONUM \\(locations.count) \\(locations.last?.coordinate.latitude ?? 0, privacy: .public) \\(locations.last?.coordinate.longitude ?? 0, privacy: .public) hız \\(locations.last?.speed ?? -9) yaş \\(-(locations.last?.timestamp.timeIntervalSinceNow ?? 0)) gezinti \\(self.isNavigating)")
        guard let location = locations.last, location.horizontalAccuracy >= 0 else { return }
'''),
('    func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) {}\n',
 '''    func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) { lab.notice("KONUM HATA \\(error.localizedDescription, privacy: .public)") }
    func locationManagerDidPauseLocationUpdates(_ manager: CLLocationManager) { lab.notice("KONUM DURDU") }
    func locationManagerDidResumeLocationUpdates(_ manager: CLLocationManager) { lab.notice("KONUM SÜRDÜ") }
'''),
('        isNavigating = navigating\n', '        lab.notice("GEZİNTİ \\(navigating) izin \\(String(describing: self.access), privacy: .public)")\n        isNavigating = navigating\n'),
)
sub('Enlem/Map/MapController.swift',
('        guard press.state == .began else { return }\n',
 '        lab.notice("BASILI \\(press.state.rawValue) \\(String(describing: press.location(in: self.view)), privacy: .public)")\n        guard press.state == .began else { return }\n'),
)
sub('Enlem/App/AppModel.swift',
('            let place = await search.place(at: coordinate)\n',
 '            lab.notice("ADRES aranıyor")\n            let place = await search.place(at: coordinate)\n            lab.notice("ADRES bulundu \\(place.name, privacy: .public) iptal \\(Task.isCancelled)")\n'),
)
sub('Enlem/App/RootView.swift',
('        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)\n        .dynamicTypeSize(...DynamicTypeSize.accessibility1)\n',
 '        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)\n        .modifier(PanelDragLab())\n        .dynamicTypeSize(...DynamicTypeSize.accessibility1)\n'),
)
open('Enlem/App/Lab.swift', 'w').write('''import SwiftUI

struct PanelDragLab: ViewModifier {
    private let variant = ProcessInfo.processInfo.environment["LAB_DRAG"] ?? "0"
    func body(content: Content) -> some View {
        switch variant {
        case "1": content.gesture(PanelPan(cancels: false))
        case "2": content.gesture(PanelPan(cancels: true))
        case "3": content.background(PanInstaller(cancels: false))
        case "4": content.background(PanInstaller(cancels: true))
        default: content
        }
    }
}

private struct PanelPan: UIGestureRecognizerRepresentable {
    let cancels: Bool

    func makeCoordinator(converter: CoordinateSpaceConverter) -> Arbiter { Arbiter() }

    func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
        let pan = UIPanGestureRecognizer()
        pan.cancelsTouchesInView = false
        pan.delegate = context.coordinator
        return pan
    }

    func handleUIGestureRecognizerAction(_ pan: UIPanGestureRecognizer, context: Context) {
        panned(pan, cancels: cancels)
    }
}

private struct PanInstaller: UIViewRepresentable {
    let cancels: Bool

    func makeUIView(context: Context) -> Probe { Probe(cancels: cancels) }
    func updateUIView(_ view: Probe, context: Context) {}

    final class Probe: UIView {
        private let arbiter = Arbiter()
        private let cancels: Bool
        private weak var pan: UIPanGestureRecognizer?

        init(cancels: Bool) {
            self.cancels = cancels
            super.init(frame: .zero)
            isUserInteractionEnabled = false
        }
        required init?(coder: NSCoder) { nil }

        override func didMoveToWindow() {
            guard window != nil, pan == nil,
                  let host = sequence(first: self as UIResponder, next: { $0.next }).first(where: { $0 is UIViewController }) as? UIViewController
            else { return }
            let pan = UIPanGestureRecognizer(target: self, action: #selector(moved(_:)))
            pan.cancelsTouchesInView = false
            pan.delegate = arbiter
            host.view.addGestureRecognizer(pan)
            self.pan = pan
            lab.notice("KURULDU \\(String(describing: type(of: host)), privacy: .public) \\(String(describing: type(of: host.view!)), privacy: .public)")
        }

        @objc private func moved(_ pan: UIPanGestureRecognizer) { panned(pan, cancels: cancels) }
    }
}

private func panned(_ pan: UIPanGestureRecognizer, cancels: Bool) {
    guard pan.state != .changed else { return }
    lab.notice("ÇEKME durum \\(pan.state.rawValue) görünüm \\(String(describing: type(of: pan.view!)), privacy: .public)")
    guard pan.state == .began else { return }
    var view = pan.view
    for _ in 0..<8 {
        guard let current = view else { break }
        for other in current.gestureRecognizers ?? [] where other !== pan {
            lab.notice("TANIYICI \\(String(describing: type(of: current)), privacy: .public) / \\(String(describing: type(of: other)), privacy: .public) durum \\(other.state.rawValue)")
            if cancels, !(other is UIPanGestureRecognizer), other.state != .possible || current === pan.view {
                other.isEnabled = false
                other.isEnabled = true
            }
        }
        view = current.superview
    }
}

private final class Arbiter: NSObject, UIGestureRecognizerDelegate {
    func gestureRecognizer(_ pan: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
        lab.notice("SORU \\(String(describing: type(of: other)), privacy: .public) \\(other is UIPanGestureRecognizer)")
        return other is UIPanGestureRecognizer
    }
}
''')
open('EnlemUITests/LabTests.swift', 'w').write('''import CoreLocation
import XCTest

final class LabTests: AppTestCase {
    @MainActor
    func testDrag() throws {
        var lines: [String] = []
        for variant in ["0", "1", "2", "3", "4"] {
            let app = try launch(environment: ["LAB_DRAG": variant])
            app.buttons["work"].tap()
            let fastest = app.buttons["route-fastest"], origin = app.buttons["origin"], field = app.textFields["search-field"]
            guard fastest.waitForExistence(timeout: 30) else { lines.append("\\(variant) rota yok"); continue }
            pause(2)
            let top = origin.frame.midY / app.frame.height
            drag(app, from: top, to: top + 0.3)
            pause(2)
            let down = field.exists, lower = origin.exists ? origin.frame.midY / app.frame.height : -1
            if down { app.buttons["Vazgeç"].tap(); pause(2) }
            let again = origin.frame.midY / app.frame.height
            drag(app, from: again, to: 0.12)
            pause(2)
            let up = field.exists, upper = origin.exists ? origin.frame.midY / app.frame.height : -1
            shoot("surukle-\\(variant)")
            if up { app.buttons["Vazgeç"].tap(); pause(2) }
            origin.tap()
            let tapped = field.waitForExistence(timeout: 4)
            lines.append("SECENEK \\(variant): aşağı çekince açıldı=\\(down) (\\(top) -> \\(lower)), yukarı çekince açıldı=\\(up) (\\(again) -> \\(upper)), dokununca açıldı=\\(tapped)")
            app.terminate()
        }
        note("surukle", lines)
    }

    @MainActor
    func testLocation() throws {
        let app = try launch()
        app.buttons["work"].tap()
        XCTAssertTrue(app.buttons["route-fastest"].waitForExistence(timeout: 30))
        app.buttons["start"].tap()
        let banner = app.descendants(matching: .any)["turn-banner"].firstMatch
        XCTAssertTrue(banner.waitForExistence(timeout: 15))
        var lines = ["başta \\(banner.label)"]
        for step in 0..<10 {
            stand(at: CLLocationCoordinate2D(latitude: 41.0790 - Double(step) * 0.0001, longitude: 29.0110), speed: 12, course: 180)
            pause(1)
        }
        lines.append("XCUIDevice sonrası \\(banner.label) hız=\\(app.staticTexts["km/sa"].exists)")
        shoot("konum-1")
        // Sunucudaki döngü bu dosyayı görünce konumu simctl ile yürütür.
        try "basla".write(toFile: "/tmp/enlem-konum", atomically: true, encoding: .utf8)
        pause(15)
        lines.append("simctl sonrası \\(banner.label) hız=\\(app.staticTexts["km/sa"].exists)")
        shoot("konum-2")
        note("konum", lines)
        app.buttons["end"].tap()
        XCTAssertTrue(app.buttons["search"].waitForExistence(timeout: 10))
    }

    @MainActor
    func testPress() throws {
        let app = try launch()
        let directions = app.buttons["directions"]
        pause(3)
        var lines: [String] = []
        for (x, y, seconds) in [(0.35, 0.4, 1.0), (0.6, 0.3, 1.0), (0.3, 0.25, 2.0)] {
            app.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)).press(forDuration: seconds)
            let opened = directions.waitForExistence(timeout: 12)
            shoot("basili-\\(Int(x * 100))")
            lines.append("BASILI \\(x),\\(y) \\(seconds) sn: açıldı=\\(opened)")
            if opened { app.buttons["close"].tap(); pause(2) }
        }
        note("basili", lines)
    }
}
''')
