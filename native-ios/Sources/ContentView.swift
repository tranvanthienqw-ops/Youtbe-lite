import SwiftUI
import WebKit
import UIKit
import AVFoundation

struct ContentView: View {
    @EnvironmentObject private var audioPlayer: BackgroundAudioPlayer
    @State private var selection = 0

    var body: some View {
        TabView(selection: $selection) {
            YouTubeWebView()
                .ignoresSafeArea(edges: .bottom)
                .tabItem { Label("YouTube", systemImage: "play.rectangle.fill") }
                .tag(0)

            JamendoMusicView()
                .tabItem { Label("Background Music", systemImage: "headphones") }
                .tag(1)
        }
        .tint(Color(red: 1, green: 0.30, blue: 0.40))
        .safeAreaInset(edge: .bottom) {
            if let track = audioPlayer.currentTrack {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(track.name).font(.subheadline.weight(.semibold)).lineLimit(1)
                        Text(track.artist_name).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    }
                    Spacer()
                    Button { audioPlayer.togglePlayback() } label: {
                        Image(systemName: audioPlayer.isPlaying ? "pause.fill" : "play.fill")
                            .font(.title3)
                    }
                    Button { audioPlayer.stop() } label: {
                        Image(systemName: "xmark").font(.subheadline)
                    }
                }
                .padding(.horizontal, 16).padding(.vertical, 10)
                .background(.ultraThinMaterial)
            }
        }
    }
}

struct YouTubeWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let contentController = WKUserContentController()
        let bridgeScript = WKUserScript(
            source: """
            (function () {
                if (window.__youtubeBackgroundAudioBridgeInstalled) return;
                window.__youtubeBackgroundAudioBridgeInstalled = true;
                const notifyNative = function () {
                    try {
                        window.webkit.messageHandlers.youtubeBackgroundAudio.postMessage("user-interaction");
                    } catch (_) {}
                };
                document.addEventListener("click", notifyNative, true);
                document.addEventListener("touchend", notifyNative, { capture: true, passive: true });
            })();
            """,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        contentController.addUserScript(bridgeScript)
        contentController.add(context.coordinator, name: "youtubeBackgroundAudio")

        let configuration = WKWebViewConfiguration()
        configuration.userContentController = contentController
        configuration.allowsInlineMediaPlayback = true

        let webView = WKWebView(frame: .zero, configuration: configuration)
        context.coordinator.webView = webView
        webView.isOpaque = false
        webView.backgroundColor = UIColor(red: 11/255, green: 13/255, blue: 18/255, alpha: 1)
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.load(URLRequest(url: URL(string: "https://youtube-lite-kappa.vercel.app")!))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler {
        weak var webView: WKWebView?

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "youtubeBackgroundAudio" else { return }
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, mode: .moviePlayback, options: [])
                try session.setActive(true)
            } catch {
                NSLog("Unable to activate background movie audio: %@", error.localizedDescription)
            }
        }
    }
}
struct JamendoMusicView: View {
    @EnvironmentObject private var audioPlayer: BackgroundAudioPlayer
    @State private var query = "lofi"
    @State private var tracks: [JamendoTrack] = []
    @State private var isLoading = false
    @State private var errorMessage: String?

    var body: some View {
        NavigationStack {
            VStack(spacing: 14) {
                HStack {
                    Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
                    TextField("Search songs or artists...", text: $query)
                        .submitLabel(.search)
                        .onSubmit { Task { await search() } }
                    Button { Task { await search() } } label: {
                        Image(systemName: "arrow.right.circle.fill").font(.title2)
                    }
                    .disabled(query.trimmingCharacters(in: .whitespaces).isEmpty || isLoading)
                }
                .padding(12).background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 12))

                if isLoading { ProgressView("Searching music...") }
                if let errorMessage { Text(errorMessage).font(.footnote).foregroundStyle(.red) }

                List(tracks) { track in
                    HStack(spacing: 12) {
                        AsyncImage(url: URL(string: track.album_image ?? "")) { image in
                            image.resizable().scaledToFill()
                        } placeholder: {
                            RoundedRectangle(cornerRadius: 8).fill(Color.white.opacity(0.08))
                                .overlay(Image(systemName: "music.note").foregroundStyle(.secondary))
                        }
                        .frame(width: 54, height: 54).clipShape(RoundedRectangle(cornerRadius: 8))

                        VStack(alignment: .leading, spacing: 4) {
                            Text(track.name).font(.subheadline.weight(.semibold)).lineLimit(2)
                            Text(track.artist_name).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                            if let license = track.license_ccurl {
                                Link("View license", destination: URL(string: license)!)
                                    .font(.caption2)
                            }
                        }
                        Spacer(minLength: 4)
                        Button { audioPlayer.play(track) } label: {
                            Image(systemName: audioPlayer.currentTrack?.id == track.id && audioPlayer.isPlaying ? "waveform" : "play.fill")
                                .font(.title3)
                        }
                        .buttonStyle(.borderless)
                    }
                    .padding(.vertical, 4)
                    .listRowBackground(Color.white.opacity(0.035))
                }
                .listStyle(.plain)
            }
            .padding(.horizontal, 14)
            .navigationTitle("Background Music")
            .task { if tracks.isEmpty { await search() } }
        }
    }

    @MainActor
    private func search() async {
        let term = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !term.isEmpty else { return }
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }
        do { tracks = try await JamendoService.search(term) }
        catch { errorMessage = "Unable to load music: \(error.localizedDescription)" }
    }
}
