// swift-tools-version: 5.8

import PackageDescription
import AppleProductTypes

let package = Package(
    name: "Santiye",
    platforms: [
        .iOS("16.4")
    ],
    products: [
        .iOSApplication(
            name: "Santiye",
            targets: ["AppModule"],
            bundleIdentifier: "com.hwl2k.santiye",
            displayVersion: "1.0",
            bundleVersion: "1",
            appIcon: .asset("AppIcon"),
            accentColor: .presetColor(.orange),
            supportedDeviceFamilies: [
                .pad,
                .phone
            ],
            supportedInterfaceOrientations: [
                .landscapeRight,
                .landscapeLeft,
                .portrait
            ]
        )
    ],
    targets: [
        .executableTarget(
            name: "AppModule",
            path: ".",
            resources: [
                .copy("Oyun"),
                .process("Assets.xcassets")
            ]
        )
    ]
)
