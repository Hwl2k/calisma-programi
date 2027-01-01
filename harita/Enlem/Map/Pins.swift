import EnlemCore
import UIKit

/// Haritanın üstündeki işaretler tahtası. Haritayla birlikte kayar; boş yerine dokunmak haritaya geçer.
final class PinBoard: UIView {
    /// Coğrafi noktanın ekrandaki yeri
    var point: (Coordinate) -> CGPoint = { _ in .zero }

    func add(_ pin: Pin) {
        // Üst üste binince önemli olan öne gelir.
        let above = subviews.first { ($0 as? Pin)?.rank ?? 0 > pin.rank }
        if let above { insertSubview(pin, belowSubview: above) } else { addSubview(pin) }
        place(pin)
    }

    func layoutPins() {
        for case let pin as Pin in subviews { place(pin) }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        layoutPins()
    }

    private func place(_ pin: Pin) {
        let point = point(pin.coordinate)
        guard point.x.isFinite, point.y.isFinite else { return }
        pin.isHidden = !bounds.insetBy(dx: -120, dy: -120).contains(point)
        pin.center = CGPoint(x: point.x + pin.offset.x, y: point.y + pin.offset.y)
    }

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let hit = super.hitTest(point, with: event)
        return hit === self ? nil : hit
    }
}

/// Coğrafi bir noktaya bağlı görünüm
class Pin: UIView {
    var coordinate = Coordinate(latitude: 0, longitude: 0)
    /// Görünümün ortasının noktaya uzaklığı
    var offset = CGPoint.zero
    /// Büyük olan üstte durur.
    let rank: Int
    var onTap: (() -> Void)? { didSet { isUserInteractionEnabled = onTap != nil } }

    init(size: CGSize, rank: Int) {
        self.rank = rank
        super.init(frame: CGRect(origin: .zero, size: size))
        isUserInteractionEnabled = false
        isAccessibilityElement = true
        addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(tapped)))
        registerForTraitChanges([UITraitUserInterfaceStyle.self]) { (pin: Self, _) in pin.recolor() }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Arayüz dosyası kullanılmıyor") }

    func recolor() {}

    @objc private func tapped() { onTap?() }

    override func accessibilityActivate() -> Bool {
        onTap?()
        return onTap != nil
    }

    override func didMoveToSuperview() {
        super.didMoveToSuperview()
        if superview != nil { recolor() }
    }

    func cast(_ path: CGPath, radius: CGFloat = 5, opacity: Float = 0.3) {
        layer.shadowColor = UIColor.black.cgColor
        layer.shadowOpacity = opacity
        layer.shadowRadius = radius
        layer.shadowOffset = CGSize(width: 0, height: 2)
        layer.shadowPath = path
    }

    func color(_ color: UIColor) -> CGColor { color.resolvedColor(with: traitCollection).cgColor }
}

func circle(_ center: CGPoint, _ radius: CGFloat) -> CGPath {
    CGPath(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2), transform: nil)
}

/// Başlangıç halkası, varış iğnesi ya da arama sonucu
final class PlacePin: Pin {
    enum Role { case result, selected, origin, destination }

    let place: Place
    private let role: Role
    private let head = CAShapeLayer(), stem = CAShapeLayer(), core = CAShapeLayer()
    private let icon = UIImageView()

    init(_ place: Place, role: Role) {
        self.place = place
        self.role = role
        let size: CGSize = switch role {
        case .origin: CGSize(width: 20, height: 20)
        case .destination: CGSize(width: 38, height: 64)
        case .result: CGSize(width: 34, height: 34)
        case .selected: CGSize(width: 46, height: 72)
        }
        super.init(size: size, rank: role == .origin ? 1 : role == .result ? 2 : 4)
        coordinate = place.coordinate
        accessibilityLabel = place.name
        isAccessibilityElement = role != .origin
        for part in [stem, head, core] { layer.addSublayer(part) }
        addSubview(icon)
        icon.contentMode = .center

        let radius = size.width / 2, center = CGPoint(x: radius, y: radius)
        head.path = circle(center, radius)
        cast(circle(center, radius))
        switch role {
        case .origin:
            core.path = circle(center, 5)
        case .result:
            icon.frame = bounds
            icon.image = UIImage(systemName: place.symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .semibold))
        case .selected, .destination:
            // Gövdesi yere inen, ayağı kare iğne
            let foot: CGFloat = 11
            let line = UIBezierPath(rect: CGRect(x: radius - 1.5, y: size.width - 2, width: 3, height: size.height - size.width))
            line.append(UIBezierPath(rect: CGRect(x: radius - foot / 2, y: size.height - foot, width: foot, height: foot)))
            stem.path = line.cgPath
            offset = CGPoint(x: 0, y: -(size.height / 2 - foot / 2))
            if role == .destination {
                core.path = CGPath(rect: CGRect(x: radius - 5, y: radius - 5, width: 10, height: 10), transform: nil)
            } else {
                icon.frame = CGRect(x: 0, y: 0, width: size.width, height: size.width)
                icon.image = UIImage(systemName: place.symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 19, weight: .semibold))
            }
        }
    }

    override func recolor() {
        head.fillColor = color(role == .origin ? .white : .action)
        stem.fillColor = color(.action)
        core.fillColor = color(role == .origin ? .black : .onAction)
        icon.tintColor = .onAction
    }
}

/// Rota üzerindeki süre balonu. Sivri köşesi yola değer.
final class RouteBalloon: Pin {
    let routeID: Route.ID
    let corner: BalloonLayout.Corner
    private let isSelected: Bool
    private let label = UILabel()

    init(routeID: Route.ID, text: String, isSelected: Bool, corner: BalloonLayout.Corner) {
        self.routeID = routeID
        self.corner = corner
        self.isSelected = isSelected
        let size = Self.size(text, isSelected: isSelected)
        super.init(size: size, rank: isSelected ? 6 : 5)
        label.text = text
        label.font = Self.font(isSelected: isSelected)
        label.textAlignment = .center
        label.frame = bounds
        addSubview(label)
        layer.cornerRadius = 10
        layer.cornerCurve = .continuous
        // Yola değen köşe yuvarlanmaz.
        layer.maskedCorners = switch corner {
        case .bottomLeft: [.layerMinXMinYCorner, .layerMaxXMinYCorner, .layerMaxXMaxYCorner]
        case .bottomRight: [.layerMinXMinYCorner, .layerMaxXMinYCorner, .layerMinXMaxYCorner]
        case .topLeft: [.layerMaxXMinYCorner, .layerMinXMaxYCorner, .layerMaxXMaxYCorner]
        case .topRight: [.layerMinXMinYCorner, .layerMinXMaxYCorner, .layerMaxXMaxYCorner]
        }
        let frame = corner.frame(tip: .zero, size: size)
        offset = CGPoint(x: frame.midX, y: frame.midY)
        cast(UIBezierPath(roundedRect: bounds, cornerRadius: 10).cgPath)
        accessibilityLabel = text
        accessibilityTraits = isSelected ? [.button, .selected] : .button
    }

    override func recolor() {
        backgroundColor = isSelected ? .action : .surface
        label.textColor = isSelected ? .onAction : .ink
    }

    private static func font(isSelected: Bool) -> UIFont { .systemFont(ofSize: isSelected ? 17 : 14, weight: .semibold) }

    static func size(_ text: String, isSelected: Bool) -> CGSize {
        let size = (text as NSString).size(withAttributes: [.font: font(isSelected: isSelected)])
        return CGSize(width: ceil(size.width) + 22, height: ceil(size.height) + 14)
    }
}

/// Dönüşün üstündeki yol adı ya da imlecin altındaki cadde
final class LabelPin: Pin {
    enum Role { case turn, street }
    let text: String

    init(text: String, role: Role) {
        self.text = text
        let font = UIFont.systemFont(ofSize: 15, weight: .semibold)
        let width = min(230, ceil((text as NSString).size(withAttributes: [.font: font]).width))
        super.init(size: CGSize(width: width + 24, height: 34), rank: role == .turn ? 7 : 9)
        let label = UILabel(frame: bounds.insetBy(dx: 12, dy: 0))
        label.text = text
        label.font = font
        label.textAlignment = .center
        label.textColor = .white
        addSubview(label)
        backgroundColor = .black
        layer.cornerRadius = 7
        layer.cornerCurve = .continuous
        layer.borderWidth = 1
        layer.borderColor = UIColor.white.withAlphaComponent(0.14).cgColor
        cast(UIBezierPath(roundedRect: bounds, cornerRadius: 7).cgPath)
        offset = role == .turn ? CGPoint(x: 0, y: -32) : CGPoint(x: 0, y: 62)
        accessibilityLabel = text
    }
}

/// Yoldaki uyarı
final class AlertPin: Pin {
    let alert: RoadAlert
    private let icon = UIImageView()

    init(_ alert: RoadAlert) {
        self.alert = alert
        super.init(size: CGSize(width: 36, height: 36), rank: 8)
        coordinate = alert.coordinate
        layer.cornerRadius = 18
        layer.borderWidth = 2.5
        layer.borderColor = UIColor.white.cgColor
        cast(circle(CGPoint(x: 18, y: 18), 18))
        icon.frame = bounds
        icon.contentMode = .center
        icon.tintColor = .white
        icon.image = UIImage(systemName: alert.kind.symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .bold))
        addSubview(icon)
        backgroundColor = alert.kind.uiColor
        accessibilityLabel = alert.kind.title
    }
}

/// Haritadaki yerlerin gri simgeleri
enum PlaceIcon {
    static func image(for name: String, isDark: Bool) -> UIImage {
        let symbol = switch name {
        case "cafe", "bakery": "cup.and.saucer.fill"
        case "restaurant", "fast_food": "fork.knife"
        case "grocery", "shop": "cart.fill"
        case "pharmacy": "cross.case.fill"
        case "hospital": "cross.fill"
        case "bank", "atm": "creditcard.fill"
        case "lodging": "bed.double.fill"
        case "fuel": "fuelpump.fill"
        case "parking": "parkingsign"
        case "museum", "attraction", "castle": "building.columns.fill"
        case "stadium": "sportscourt.fill"
        case "park": "tree.fill"
        case "college", "school": "graduationcap.fill"
        case "railway": "tram.fill"
        case "bus": "bus.fill"
        case "airport": "airplane"
        case "harbor": "ferry.fill"
        case "cinema": "film.fill"
        case "library": "book.fill"
        default: "mappin"
        }
        let size = CGSize(width: 22, height: 22)
        let fill = UIColor(white: isDark ? 0.45 : 0.52, alpha: 1), edge = UIColor(white: isDark ? 0.74 : 1, alpha: 1)
        return UIGraphicsImageRenderer(size: size).image { context in
            fill.setFill()
            edge.setStroke()
            context.cgContext.setLineWidth(1.5)
            context.cgContext.addEllipse(in: CGRect(origin: .zero, size: size).insetBy(dx: 1, dy: 1))
            context.cgContext.drawPath(using: .fillStroke)
            let glyph = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 9.5, weight: .semibold))?
                .withTintColor(.white, renderingMode: .alwaysOriginal)
            guard let glyph else { return }
            glyph.draw(at: CGPoint(x: (size.width - glyph.size.width) / 2, y: (size.height - glyph.size.height) / 2))
        }
    }
}
