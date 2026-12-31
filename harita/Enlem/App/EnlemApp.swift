import SwiftUI

@main
struct EnlemApp: App {
    @State private var model: AppModel?

    var body: some Scene {
        WindowGroup {
            if let model {
                RootView()
                    .environment(model)
                    .tint(Color.action)
            } else {
                // Harita uygulama açıldıktan sonra kurulur. Daha erken oluşturulan dokunma
                // tanıyıcılarını UIKit kaydetmez ve haritaya ilk dokunuşta uygulama kapanır.
                Color.launchBackground
                    .ignoresSafeArea()
                    .onAppear { model = AppModel() }
            }
        }
    }
}
