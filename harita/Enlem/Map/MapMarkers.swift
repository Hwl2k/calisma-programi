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

/// Yer işareti. Başlangıç daire, varış kare; sonuçlar kategori simgeli kare iğnedir.
final class PlaceMarkerView: MKAnnotationView {
    private let tile = UIView()
    private let icon = UIImageView()
    private let stem = UIView()

    override init(annotation: (any MKAnnotation)?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        for part in [stem, tile] { addSubview(part) }
        tile.addSubview(icon)
        icon.contentMode = .center
        tile.layer.cornerCurve = .continuous
        tile.layer.shadowColor = UIColor.black.cgColor
        tile.layer.shadowOpacity = 0.35
        tile.layer.shadowRadius = 5
        tile.layer.shadowOffset = CGSize(width: 0, height: 2)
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
        let fill = UIColor.action, content = UIColor.onAction
        switch marker.role {
        case .origin:
            layout(size: 20, radius: 10, stem: 0)
            icon.image = nil
            tile.backgroundColor = content
            tile.layer.borderWidth = 5
        case .destination:
            layout(size: 26, radius: 7, stem: 12)
            icon.image = Self.square
            tile.backgroundColor = fill
            tile.layer.borderWidth = 0
        case .result, .selected:
            let isSelected = marker.role == .selected
            layout(size: isSelected ? 44 : 34, radius: isSelected ? 14 : 11, stem: isSelected ? 14 : 8)
            icon.image = UIImage(
                systemName: marker.place.symbol,
                withConfiguration: UIImage.SymbolConfiguration(pointSize: isSelected ? 18 : 14, weight: .bold)
            )
            tile.backgroundColor = fill
            tile.layer.borderWidth = 0
        }
        icon.tintColor = content
        stem.backgroundColor = fill
        tile.layer.borderColor = fill.resolvedColor(with: traitCollection).cgColor
        zPriority = marker.role == .result ? .defaultUnselected : .defaultSelected
        displayPriority = marker.role == .result ? .defaultHigh : .required
        collisionMode = .rectangle
        isAccessibilityElement = true
        accessibilityLabel = marker.place.name
    }

    private func layout(size: CGFloat, radius: CGFloat, stem length: CGFloat) {
        bounds = CGRect(x: 0, y: 0, width: size, height: size + length)
        tile.frame = CGRect(x: 0, y: 0, width: size, height: size)
        tile.layer.cornerRadius = radius
        tile.layer.shadowPath = UIBezierPath(roundedRect: tile.bounds, cornerRadius: radius).cgPath
        icon.frame = tile.bounds
        stem.frame = CGRect(x: size / 2 - 1.5, y: size - 2, width: 3, height: length + 2)
        stem.isHidden = length == 0
        // Sapın ucu tam koordinata değsin.
        centerOffset = CGPoint(x: 0, y: length > 0 ? -(size + length) / 2 : 0)
    }

    private static let square = UIGraphicsImageRenderer(size: CGSize(width: 9, height: 9)).image { context in
        context.fill(CGRect(x: 0, y: 0, width: 9, height: 9))
    }.withRenderingMode(.alwaysTemplate)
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
    private static let radius: CGFloat = 12
    private let label = UILabel()
    private let body = UIView()

    override init(annotation: (any MKAnnotation)?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        addSubview(body)
        body.addSubview(label)
        body.layer.cornerCurve = .continuous
        body.layer.cornerRadius = Self.radius
        body.layer.shadowColor = UIColor.black.cgColor
        body.layer.shadowOpacity = 0.4
        body.layer.shadowRadius = 6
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
        .systemFont(ofSize: isSelected ? 17 : 14, weight: .bold, width: .expanded)
    }

    static func size(_ text: String, isSelected: Bool) -> CGSize {
        let size = (text as NSString).size(withAttributes: [.font: font(isSelected: isSelected)])
        return CGSize(width: ceil(size.width) + 24, height: ceil(size.height) + 14)
    }

    private func configure() {
        guard let balloon = annotation as? RouteBalloon else { return }
        label.text = balloon.text
        label.font = Self.font(isSelected: balloon.isSelected)
        label.textColor = balloon.isSelected ? .onAction : .ink
        body.backgroundColor = balloon.isSelected ? .action : .surfaceRaised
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
