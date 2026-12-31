// swift-tools-version: 6.0
import PackageDescription

// Uygulamanın Apple çatılarına bağlı olmayan mantığı: rota geometrisi, yönlendirme,
// trafik ve çıkış saati hesapları. Mac olmadan (Linux'ta da) derlenir ve test edilir.
let package = Package(
    name: "EnlemCore",
    platforms: [.iOS(.v18), .macOS(.v15)],
    products: [
        .library(name: "EnlemCore", targets: ["EnlemCore"])
    ],
    targets: [
        .target(name: "EnlemCore"),
        .testTarget(name: "EnlemCoreTests", dependencies: ["EnlemCore"])
    ]
)
