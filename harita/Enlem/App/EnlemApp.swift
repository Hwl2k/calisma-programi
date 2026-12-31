import SwiftUI

@main
struct EnlemApp: App {
    @State private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(Color.ink)
        }
    }
}
