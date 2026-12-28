import SwiftUI

@main
struct SantiyeApp: App {
    var body: some Scene {
        WindowGroup {
            OyunEkrani()
                .ignoresSafeArea()
                .background(Color.black)
                .statusBarHidden(true)
                .persistentSystemOverlays(.hidden)
                .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        }
    }
}
