import EnlemCore
import MapKit

nonisolated final class PlaceAnnotation: NSObject, MKAnnotation {
    nonisolated enum Role { case result, selected, origin, destination }

    let place: Place
    let role: Role
    let coordinate: CLLocationCoordinate2D
    var title: String? { place.name }

    init(place: Place, role: Role) {
        self.place = place
        self.role = role
        coordinate = CLLocationCoordinate2D(place.coordinate)
    }
}

/// Yer işareti. Başlangıç mavi halka; varış ve sonuçlar beyaz kenarlı, yeşil ya da mavi damladır.
final class PlaceMarkerView: MKAnnotationView {
    private let shape = CAShapeLayer()
    private let icon = UIImageView()

    override init(annotation: (any MKAnnotation)?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        layer.addSublayer(shape)
        addSubview(icon)
        icon.contentMode = .center
        shape.lineJoin = .round
        shape.shadowColor = UIColor.black.cgColor
        shape.shadowOpacity = 0.28
        shape.shadowRadius = 4
        shape.shadowOffset = CGSize(width: 0, height: 2)
        configure()
        registerForTraitChanges([UITraitUserInterfaceStyle.self]) { (marker: PlaceMarkerView, _) in marker.configure() }
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Arayüz dosyası kullanılmıyor") }

    override var annotation: (any MKAnnotation)? {
        didSet { configure() }
    }

    private func configure() {
        guard let marker = annotation as? PlaceAnnotation else { return }
        let tone: UIColor = marker.role != .destination && marker.place.tone == .blue ? .routeLine : .action
        switch marker.role {
        case .origin:
            draw(ring: 10, fill: .white, border: .routeLine, width: 5)
            icon.image = nil
        case .destination:
            draw(drop: 17, fill: .action)
            icon.image = symbol("flag.checkered", size: 14)
        case .result, .selected:
            let isSelected = marker.role == .selected
            draw(drop: isSelected ? 22 : 16, fill: tone)
            icon.image = symbol(marker.place.symbol, size: isSelected ? 18 : 13)
        }
        icon.tintColor = .white
        zPriority = marker.role == .result ? .defaultUnselected : .defaultSelected
        displayPriority = marker.role == .result ? .defaultHigh : .required
        collisionMode = .rectangle
        isAccessibilityElement = true
        accessibilityLabel = marker.place.name
    }

    private func symbol(_ name: String, size: CGFloat) -> UIImage? {
        UIImage(systemName: name, withConfiguration: UIImage.SymbolConfiguration(pointSize: size, weight: .bold))
    }

    /// Ucu tam koordinata değen iğne
    private func draw(drop radius: CGFloat, fill: UIColor) {
        let border: CGFloat = 2.5, reach = radius * 1.42   // merkezden uca
        let center = CGPoint(x: radius + border, y: radius + border)
        let half = acos(radius / reach)   // ucun iki yanında yaydan ayrılma açısı
        let path = UIBezierPath(
            arcCenter: center, radius: radius, startAngle: .pi / 2 - half, endAngle: .pi / 2 + half, clockwise: false
        )
        path.addLine(to: CGPoint(x: center.x, y: center.y + reach))
        path.close()
        apply(path, fill: fill, border: .white, width: border)
        bounds = CGRect(x: 0, y: 0, width: center.x * 2, height: center.y + reach + border)
        icon.frame = CGRect(x: 0, y: 0, width: center.x * 2, height: center.y * 2)
        centerOffset = CGPoint(x: 0, y: -bounds.height / 2)
    }

    private func draw(ring radius: CGFloat, fill: UIColor, border: UIColor, width: CGFloat) {
        bounds = CGRect(x: 0, y: 0, width: radius * 2, height: radius * 2)
        apply(UIBezierPath(ovalIn: bounds.insetBy(dx: width / 2, dy: width / 2)), fill: fill, border: border, width: width)
        centerOffset = .zero
    }

    private func apply(_ path: UIBezierPath, fill: UIColor, border: UIColor, width: CGFloat) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        shape.path = path.cgPath
        shape.fillColor = fill.resolvedColor(with: traitCollection).cgColor
        shape.strokeColor = border.resolvedColor(with: traitCollection).cgColor
        shape.lineWidth = width
        shape.shadowPath = path.cgPath
        CATransaction.commit()
    }
}

/// Rota üzerindeki süre balonu. Sivri köşesi yolun `point` noktasına değer.
nonisolated final class RouteBalloon: NSObject, MKAnnotation {
    let routeID: Route.ID
    let text: String
    let isSelected: Bool
    let point: Coordinate
    let corner: BalloonLayout.Corner
    var coordinate: CLLocationCoordinate2D { CLLocationCoordinate2D(point) }

    init(routeID: Route.ID, text: String, isSelected: Bool, point: Coordinate, corner: BalloonLayout.Corner) {
        self.routeID = routeID
        self.text = text
        self.isSelected = isSelected
        self.point = point
        self.corner = corner
    }
}

final class RouteBalloonView: MKAnnotationView {
    private static let radius: CGFloat = 15
    private let label = UILabel()
    private let body = UIView()

    override init(annotation: (any MKAnnotation)?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        addSubview(body)
        body.addSubview(label)
        body.layer.cornerCurve = .continuous
        body.layer.cornerRadius = Self.radius
        body.layer.shadowColor = UIColor.black.cgColor
        body.layer.shadowOpacity = 0.24
        body.layer.shadowRadius = 5
        body.layer.shadowOffset = CGSize(width: 0, height: 2)
        label.textAlignment = .center
        configure()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Arayüz dosyası kullanılmıyor") }

    override var annotation: (any MKAnnotation)? {
        didSet { configure() }
    }

    private static func font(isSelected: Bool) -> UIFont {
        let font = UIFont.systemFont(ofSize: isSelected ? 18 : 15, weight: .bold)
        return font.fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: 0) } ?? font
    }

    static func size(_ text: String, isSelected: Bool) -> CGSize {
        let size = (text as NSString).size(withAttributes: [.font: font(isSelected: isSelected)])
        return CGSize(width: ceil(size.width) + 24, height: ceil(size.height) + 14)
    }

    private func configure() {
        guard let balloon = annotation as? RouteBalloon else { return }
        label.text = balloon.text
        label.font = Self.font(isSelected: balloon.isSelected)
        label.textColor = balloon.isSelected ? .white : .ink
        body.backgroundColor = balloon.isSelected ? .routeCasing : .surface
        let size = Self.size(balloon.text, isSelected: balloon.isSelected)
        bounds = CGRect(origin: .zero, size: size)
        body.frame = bounds
        label.frame = bounds

        let frame = balloon.corner.frame(tip: .zero, size: size)
        centerOffset = CGPoint(x: frame.midX, y: frame.midY)
        // Yola değen köşe yuvarlanmaz.
        let (rounded, path): (CACornerMask, UIRectCorner) = switch balloon.corner {
        case .bottomLeft: ([.layerMinXMinYCorner, .layerMaxXMinYCorner, .layerMaxXMaxYCorner], [.topLeft, .topRight, .bottomRight])
        case .bottomRight: ([.layerMinXMinYCorner, .layerMaxXMinYCorner, .layerMinXMaxYCorner], [.topLeft, .topRight, .bottomLeft])
        case .topLeft: ([.layerMaxXMinYCorner, .layerMinXMaxYCorner, .layerMaxXMaxYCorner], [.topRight, .bottomLeft, .bottomRight])
        case .topRight: ([.layerMinXMinYCorner, .layerMinXMaxYCorner, .layerMaxXMaxYCorner], [.topLeft, .bottomLeft, .bottomRight])
        }
        body.layer.maskedCorners = rounded
        body.layer.shadowPath = UIBezierPath(
            roundedRect: bounds, byRoundingCorners: path, cornerRadii: CGSize(width: Self.radius, height: Self.radius)
        ).cgPath

        zPriority = balloon.isSelected ? .defaultSelected : .defaultUnselected
        displayPriority = .required
        collisionMode = .rectangle
        isAccessibilityElement = true
        accessibilityLabel = balloon.text
        accessibilityTraits = balloon.isSelected ? [.button, .selected] : .button
    }
}
