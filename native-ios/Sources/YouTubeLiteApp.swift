import SwiftUI

@main
struct YouTubeLiteApp: App {
    @StateObject private var audioPlayer = BackgroundAudioPlayer()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(audioPlayer)
                .preferredColorScheme(.dark)
        }
    }
}
