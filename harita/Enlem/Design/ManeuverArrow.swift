import EnlemCore
import SwiftUI

/// Dönüş oku. Hazır simge yerine kavşağın gerçek açısıyla çizilir: 60°'lik sapakla
/// 100°'lik dönüş ekranda da farklı görünür.
nonisolated struct ManeuverArrow: Shape {
    /// Sağa artı, sola eksi (derece)
    var angle: Double

    var animatableData: Double {
        get { angle }
        set { angle = newValue }
    }

    func path(in rect: CGRect) -> Path {
        let side = Double(min(rect.width, rect.height))
        let turn = max(-172, min(172, angle))
        let width = side * 0.17
        let head = side * 0.25

        // Birim uzayda (y yukarı) eksen çizgisi: alttan gelir, yayla döner, kolla çıkar.
        let radius = side * 0.16
        let stem = side * 0.40
        let arm = side * (abs(turn) > 125 ? 0.42 : 0.30)
        let sign: Double = turn < 0 ? -1 : 1
        let sweep = abs(turn) * .pi / 180

        var axis: [CGPoint] = [.zero, CGPoint(x: 0, y: stem)]
        if sweep > 0.02 {
            let steps = max(2, Int(sweep / 0.12))
            for i in 1...steps {
                let t = sweep * Double(i) / Double(steps)
                axis.append(CGPoint(x: sign * radius * (1 - cos(t)), y: stem + radius * sin(t)))
            }
        }
        let direction = CGVector(dx: sign * sin(sweep), dy: cos(sweep))
        let last = axis[axis.count - 1]
        let neck = CGPoint(x: last.x + direction.dx * arm * 0.55, y: last.y + direction.dy * arm * 0.55)
        // Gövde ucun içine biraz girer; ikisi arasında ek yeri görünmez.
        axis.append(CGPoint(x: neck.x + direction.dx * head * 0.2, y: neck.y + direction.dy * head * 0.2))

        let normal = CGVector(dx: -direction.dy, dy: direction.dx)
        let half = head * 0.78
        let shape = Path.arrow(along: axis, width: width, head: [
            CGPoint(x: neck.x + direction.dx * head, y: neck.y + direction.dy * head),
            CGPoint(x: neck.x + normal.dx * half, y: neck.y + normal.dy * half),
            CGPoint(x: neck.x - normal.dx * half, y: neck.y - normal.dy * half)
        ])

        // Kutuya ortala ve y eksenini çevir.
        let box = shape.boundingRect
        let scale = min(rect.width / box.width, rect.height / box.height, 1)
        return shape.applying(
            CGAffineTransform(translationX: rect.midX, y: rect.midY)
                .scaledBy(x: scale, y: -scale)
                .translatedBy(x: -box.midX, y: -box.midY)
        )
    }
}

nonisolated extension Path {
    /// Gövde ile uç tek parça olur; üst üste bindikleri yerde dolgu delinmez.
    fileprivate static func arrow(along axis: [CGPoint], width: Double, head: [CGPoint]) -> Path {
        let line = Path { $0.addLines(axis) }
        let tip = Path { path in
            path.addLines(head)
            path.closeSubpath()
        }
        return line.strokedPath(StrokeStyle(lineWidth: width, lineCap: .butt, lineJoin: .round)).union(tip)
    }
}

/// Dönel kavşakta izlenen yol: alttan girer, halkayı dolaşır, çıkışın gerçek yönünde biter.
nonisolated struct RoundaboutArrow: Shape {
    /// Girişe göre çıkış yönü: sağa artı, sola eksi (derece)
    var angle: Double
    var isClockwise: Bool

    /// Halkanın yarıçapı ve çizgi kalınlığı, kutunun kenarına oranla
    static let radius = 0.22
    static let width = 0.115

    func path(in rect: CGRect) -> Path {
        let side = Double(min(rect.width, rect.height))
        let head = side * 0.2
        // Geri dönüşte halka neredeyse baştan sona dolaşılır; çıkış kolu girişin üstüne binmesin.
        let turn = abs(angle) > 150 ? (isClockwise ? 140 : -140) : max(-140, min(140, angle))
        let exit = turn * .pi / 180
        func point(_ heading: Double, _ distance: Double) -> CGPoint {
            CGPoint(x: rect.midX + sin(heading) * distance, y: rect.midY - cos(heading) * distance)
        }

        let entry: Double = isClockwise ? -.pi : .pi
        let steps = max(3, Int(abs(exit - entry) / 0.12))
        var axis = [point(entry, side * 0.5)]
        for i in 0...steps {
            axis.append(point(entry + (exit - entry) * Double(i) / Double(steps), side * Self.radius))
        }
        let neck = side * 0.5 - head
        axis.append(point(exit, neck + head * 0.2))

        let base = point(exit, neck)
        let normal = CGVector(dx: cos(exit) * head * 0.78, dy: sin(exit) * head * 0.78)
        return Path.arrow(along: axis, width: side * Self.width, head: [
            point(exit, side * 0.5),
            CGPoint(x: base.x + normal.dx, y: base.y + normal.dy),
            CGPoint(x: base.x - normal.dx, y: base.y - normal.dy)
        ])
    }
}

/// Manevranın simgesi: dönüşler kavşak açısıyla çizilir, varış tanıdık bir simgedir.
struct ManeuverGlyph: View {
    let maneuver: Maneuver
    var size: CGFloat
    /// Dönel kavşakta kaçıncı çıkış; halkanın ortasına yazılır
    var exit: Int?

    var body: some View {
        Group {
            switch maneuver.kind {
            case .arrive:
                Image(systemName: "flag.checkered").font(.system(size: size * 0.72, weight: .bold))
            case .roundabout:
                ZStack {
                    // Soluk halka kavşağın kendisi, dolu çizgi izlenecek yol
                    Circle()
                        .stroke(lineWidth: size * RoundaboutArrow.width)
                        .frame(width: size * RoundaboutArrow.radius * 2, height: size * RoundaboutArrow.radius * 2)
                        .opacity(0.3)
                    RoundaboutArrow(angle: maneuver.angle, isClockwise: maneuver.isClockwise)
                    if let exit { Text(verbatim: "\(exit)").font(.system(size: size * 0.21, weight: .heavy)) }
                }
            case .depart, .straight:
                ManeuverArrow(angle: 0)
            default:
                ManeuverArrow(angle: maneuver.angle)
            }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}
