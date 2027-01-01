import UIKit

/// Haritadaki aracın: dört renk araba ya da ok
enum Vehicle: String, CaseIterable, Identifiable {
    case white, red, blue, dark, arrow
    var id: Self { self }

    private var paint: UIColor {
        switch self {
        case .white, .arrow: .white
        case .red: UIColor(red: 0.898, green: 0.282, blue: 0.227, alpha: 1)
        case .blue: UIColor(red: 0.184, green: 0.435, blue: 0.878, alpha: 1)
        case .dark: UIColor(red: 0.20, green: 0.22, blue: 0.26, alpha: 1)
        }
    }

    /// Kuş bakışı araba, burnu yukarıda. 44×84'lük tuvalde çizilir.
    func image(height: CGFloat) -> UIImage {
        let scale = height / 84
        return UIGraphicsImageRenderer(size: CGSize(width: 44 * scale, height: height)).image { context in
            let canvas = context.cgContext
            canvas.scaleBy(x: scale, y: scale)
            let trim = UIColor(red: 0.08, green: 0.085, blue: 0.1, alpha: 1)
            func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }

            trim.setFill()
            UIBezierPath(roundedRect: CGRect(x: 1, y: 17, width: 42, height: 9), cornerRadius: 3).fill()

            let body = UIBezierPath()
            body.move(to: point(8, 12))
            body.addQuadCurve(to: point(22, 3), controlPoint: point(9, 3))
            body.addQuadCurve(to: point(36, 12), controlPoint: point(35, 3))
            body.addLine(to: point(37, 72))
            body.addQuadCurve(to: point(22, 81), controlPoint: point(37, 81))
            body.addQuadCurve(to: point(7, 72), controlPoint: point(7, 81))
            body.close()
            paint.setFill()
            body.fill()
            (self == .dark ? UIColor(white: 1, alpha: 0.35) : UIColor(white: 0, alpha: 0.28)).setStroke()
            body.lineWidth = 1
            body.stroke()

            let glass = UIBezierPath()
            glass.move(to: point(11, 27))
            glass.addQuadCurve(to: point(33, 27), controlPoint: point(22, 22))
            glass.addLine(to: point(30.5, 37))
            glass.addLine(to: point(13.5, 37))
            glass.close()
            glass.move(to: point(13, 62))
            glass.addLine(to: point(31, 62))
            glass.addLine(to: point(33, 70))
            glass.addQuadCurve(to: point(11, 70), controlPoint: point(22, 74))
            glass.close()
            for (edge, inner) in [(10.5, 12.5), (33.5, 31.5)] as [(CGFloat, CGFloat)] {
                glass.move(to: point(edge, 32))
                glass.addLine(to: point(inner, 39))
                glass.addLine(to: point(inner, 57))
                glass.addLine(to: point(edge, 63))
                glass.close()
            }
            trim.setFill()
            glass.fill()
        }
    }
}

/// Konum imleci: gezinirken yönü gösteren nokta, navigasyonda yola yatan araba ya da ok.
/// Hareketi yalnızca dönüşüm değiştirir, yeniden çizim olmaz.
final class PuckPin: Pin {
    enum Style: Equatable { case dot, arrow, car(Vehicle) }

    private let style: Style
    private let beam = CAShapeLayer()
    private let stage = CATransformLayer()

    init(style: Style) {
        self.style = style
        super.init(size: CGSize(width: 76, height: 76), rank: 10)
        accessibilityLabel = String(localized: "Your location")
        stage.frame = bounds
        layer.addSublayer(stage)
        let center = CGPoint(x: bounds.midX, y: bounds.midY)
        switch style {
        case .dot:
            let cone = UIBezierPath()
            cone.move(to: center)
            cone.addArc(withCenter: center, radius: 34, startAngle: -.pi / 2 - 0.45, endAngle: -.pi / 2 + 0.45, clockwise: true)
            cone.close()
            beam.path = cone.cgPath
            beam.fillColor = color(.here.withAlphaComponent(0.55))
            beam.isHidden = true
            add(beam)
            shape(circle(center, 11.5), .white, shadow: true)
            shape(circle(center, 7.5), .here)
        case .arrow:
            shape(circle(center, 27), .black, shadow: true)
            shape(circle(center, 21.5), .white)
            let nose = UIBezierPath()
            nose.move(to: CGPoint(x: center.x, y: center.y - 13))
            nose.addLine(to: CGPoint(x: center.x + 10, y: center.y + 11))
            nose.addLine(to: CGPoint(x: center.x, y: center.y + 6))
            nose.addLine(to: CGPoint(x: center.x - 10, y: center.y + 11))
            nose.close()
            shape(nose.cgPath, .black)
        case let .car(vehicle):
            let image = vehicle.image(height: 70), car = CALayer()
            car.contents = image.cgImage
            car.frame = CGRect(x: center.x - image.size.width / 2, y: center.y - 35, width: image.size.width, height: 70)
            car.shadowColor = UIColor.black.cgColor
            car.shadowOpacity = 0.45
            car.shadowRadius = 5
            car.shadowOffset = .zero
            car.shadowPath = CGPath(roundedRect: car.bounds.insetBy(dx: 3, dy: 2), cornerWidth: 12, cornerHeight: 12, transform: nil)
            add(car)
        }
    }

    private func add(_ part: CALayer) {
        part.allowsEdgeAntialiasing = true
        stage.addSublayer(part)
    }

    private func shape(_ path: CGPath, _ fill: UIColor, shadow: Bool = false) {
        let part = CAShapeLayer()
        part.frame = bounds
        part.path = path
        part.fillColor = color(fill)
        if shadow {
            part.shadowOpacity = 0.35
            part.shadowRadius = 5
            part.shadowOffset = CGSize(width: 0, height: 2)
            part.shadowPath = path
        }
        add(part)
    }

    /// - Parameters:
    ///   - heading: ekrana göre yön (derece); nil ise yön bilinmiyor
    ///   - pitch: kamera eğimi; imleç yola paralel yatar
    func orient(heading: Double?, pitch: CGFloat = 0) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        beam.isHidden = heading == nil
        var transform = CATransform3DIdentity
        transform.m34 = -1 / 500
        if pitch > 0 { transform = CATransform3DRotate(transform, pitch * .pi / 180 * 0.8, 1, 0, 0) }
        transform = CATransform3DRotate(transform, CGFloat((heading ?? 0) * .pi / 180), 0, 0, 1)
        stage.transform = transform
        CATransaction.commit()
    }
}
