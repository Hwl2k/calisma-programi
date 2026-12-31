import MapKit

/// Navigasyonda rotaya oturtulmuş konum. Her karede biz taşırız.
nonisolated final class PuckAnnotation: NSObject, MKAnnotation {
    @objc dynamic var coordinate: CLLocationCoordinate2D

    init(coordinate: CLLocationCoordinate2D) {
        self.coordinate = coordinate
    }
}

/// Konum imleci. Gezinirken yönü gösteren nokta, navigasyonda yola yatan ok.
/// Tümüyle katmanlardan oluşur; hareketi yalnızca dönüşüm değiştirir, yeniden çizim olmaz.
final class PuckView: MKAnnotationView {
    enum Style { case dot, arrow }

    private let halo = CAShapeLayer()
    private let beam = CAShapeLayer()
    private let disc = CAShapeLayer()
    private let core = CAShapeLayer()
    private let arrow = CAShapeLayer()
    private let stage = CATransformLayer()

    var style: Style = .dot {
        didSet { if style != oldValue { applyStyle() } }
    }

    override init(annotation: (any MKAnnotation)?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        frame = CGRect(x: 0, y: 0, width: 64, height: 64)
        isUserInteractionEnabled = false
        zPriority = .max
        displayPriority = .required
        collisionMode = .none

        stage.frame = bounds
        layer.addSublayer(stage)
        for part in [halo, beam, disc, core, arrow] {
            part.frame = bounds
            stage.addSublayer(part)
        }
        let center = CGPoint(x: bounds.midX, y: bounds.midY)

        halo.path = circle(center, 30)

        let cone = UIBezierPath()
        cone.move(to: center)
        cone.addArc(withCenter: center, radius: 30, startAngle: -.pi / 2 - 0.55, endAngle: -.pi / 2 + 0.55, clockwise: true)
        cone.close()
        beam.path = cone.cgPath
        beam.isHidden = true

        disc.shadowColor = UIColor.black.cgColor
        disc.shadowOpacity = 0.45
        disc.shadowRadius = 5
        disc.shadowOffset = CGSize(width: 0, height: 2)

        let nose = UIBezierPath()
        nose.move(to: CGPoint(x: center.x, y: center.y - 12))
        nose.addLine(to: CGPoint(x: center.x + 9.5, y: center.y + 10))
        nose.addLine(to: CGPoint(x: center.x, y: center.y + 5))
        nose.addLine(to: CGPoint(x: center.x - 9.5, y: center.y + 10))
        nose.close()
        arrow.path = nose.cgPath
        arrow.lineJoin = .round

        applyStyle()
        applyColors()
        registerForTraitChanges([UITraitUserInterfaceStyle.self]) { (puck: PuckView, _) in puck.applyColors() }
        isAccessibilityElement = true
        accessibilityLabel = String(localized: "Your location")
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Arayüz dosyası kullanılmıyor") }

    private func circle(_ center: CGPoint, _ radius: CGFloat) -> CGPath {
        CGPath(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2), transform: nil)
    }

    /// Koyu haritada beyaz, açık haritada siyah.
    private func applyColors() {
        let fill = UIColor.action.resolvedColor(with: traitCollection)
        let content = UIColor.onAction.resolvedColor(with: traitCollection).cgColor
        halo.fillColor = fill.withAlphaComponent(0.16).cgColor
        beam.fillColor = fill.withAlphaComponent(0.55).cgColor
        disc.fillColor = fill.cgColor
        core.fillColor = content
        arrow.fillColor = content
    }

    private func applyStyle() {
        let center = CGPoint(x: bounds.midX, y: bounds.midY)
        let radius: CGFloat = style == .arrow ? 21 : 12
        disc.path = circle(center, radius)
        disc.shadowPath = disc.path
        core.path = circle(center, 7.5)
        core.isHidden = style == .arrow
        arrow.isHidden = style == .dot
        halo.isHidden = style == .arrow
        if style == .arrow { beam.isHidden = true }
    }

    /// - Parameters:
    ///   - heading: ekrana göre yön (derece); nil ise yön bilinmiyor
    ///   - pitch: kamera eğimi; ok yola paralel yatar
    func orient(heading: Double?, pitch: CGFloat = 0) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        if style == .dot { beam.isHidden = heading == nil }
        var transform = CATransform3DIdentity
        transform.m34 = -1 / 500
        if pitch > 0 { transform = CATransform3DRotate(transform, pitch * .pi / 180 * 0.8, 1, 0, 0) }
        transform = CATransform3DRotate(transform, CGFloat((heading ?? 0) * .pi / 180), 0, 0, 1)
        stage.transform = transform
        CATransaction.commit()
    }
}
