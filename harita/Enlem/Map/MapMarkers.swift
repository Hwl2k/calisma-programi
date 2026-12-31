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

/// Rota üzerindeki süre balonu.
nonisolated final class RouteBubble: NSObject, MKAnnotation {
    let routeID: Route.ID
    let text: String
    let isSelected: Bool
    let coordinate: CLLocationCoordinate2D

    init(routeID: Route.ID, text: String, isSelected: Bool, coordinate: CLLocationCoordinate2D) {
        self.routeID = routeID
        self.text = text
        self.isSelected = isSelected
        self.coordinate = coordinate
    }
}

final class RouteBubbleView: MKAnnotationView {
    private let label = UILabel()
    private let capsule = UIView()

    override init(annotation: (any MKAnnotation)?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        addSubview(capsule)
        capsule.addSubview(label)
        capsule.layer.cornerCurve = .continuous
        capsule.layer.cornerRadius = 11
        capsule.layer.shadowColor = UIColor.black.cgColor
        capsule.layer.shadowOpacity = 0.35
        capsule.layer.shadowRadius = 6
        capsule.layer.shadowOffset = CGSize(width: 0, height: 2)
        label.textAlignment = .center
        configure()
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Arayüz dosyası kullanılmıyor") }

    override var annotation: (any MKAnnotation)? {
        didSet { configure() }
    }

    private func configure() {
        guard let bubble = annotation as? RouteBubble else { return }
        label.text = bubble.text
        label.font = .systemFont(ofSize: bubble.isSelected ? 16 : 14, weight: .bold, width: .expanded)
        label.textColor = bubble.isSelected ? .onAction : .ink
        capsule.backgroundColor = bubble.isSelected ? .action : .surfaceRaised
        let text = label.intrinsicContentSize
        let size = CGSize(width: ceil(text.width) + 22, height: ceil(text.height) + 13)
        bounds = CGRect(origin: .zero, size: size)
        capsule.frame = bounds
        label.frame = bounds
        capsule.layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: 11).cgPath
        zPriority = bubble.isSelected ? .defaultSelected : .defaultUnselected
        displayPriority = .required
        collisionMode = .rectangle
        isAccessibilityElement = true
        accessibilityLabel = bubble.text
        accessibilityTraits = bubble.isSelected ? [.button, .selected] : .button
    }
}
