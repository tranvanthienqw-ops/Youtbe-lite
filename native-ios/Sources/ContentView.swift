import SwiftUI
import WebKit
import UIKit
import AVFoundation

struct ContentView: View {
    @EnvironmentObject private var audioPlayer: BackgroundAudioPlayer
    @State private var selection = 0

    var body: some View {
        TabView(selection: $selection) {
            YouTubeWebView(audioPlayer: audioPlayer)
                .ignoresSafeArea(edges: .bottom)
                .tabItem { Label("YouTube", systemImage: "play.rectangle.fill") }
                .tag(0)

            JamendoMusicView()
                .tabItem { Label("Background Music", systemImage: "headphones") }
                .tag(1)
        }
        .tint(Color(red: 1, green: 0.30, blue: 0.40))
        .safeAreaInset(edge: .bottom) {
            if audioPlayer.hasCurrentItem {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(audioPlayer.nowPlayingTitle).font(.subheadline.weight(.semibold)).lineLimit(1)
                        Text(audioPlayer.nowPlayingArtist).font(.caption).foregroundStyle(.secondary).lineLimit(1)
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
    let audioPlayer: BackgroundAudioPlayer

    func makeCoordinator() -> Coordinator { Coordinator(audioPlayer: audioPlayer) }

    func makeUIView(context: Context) -> WKWebView {
        let contentController = WKUserContentController()
        let bridgeScript = WKUserScript(
            source: """
            (function () {
                if (window.__youtubeBackgroundAudioBridgeInstalled) return;
                window.__youtubeBackgroundAudioBridgeInstalled = true;
                window.YouTubeFutureBackgroundAudio = {
                    play: function (item) {
                        window.webkit.messageHandlers.backgroundAudio.postMessage({
                            action: "play",
                            url: item.url,
                            title: item.title || "Audio",
                            artist: item.artist || ""
                        });
                    },
                    pause: function () {
                        window.webkit.messageHandlers.backgroundAudio.postMessage({ action: "pause" });
                    },
                    resume: function () {
                        window.webkit.messageHandlers.backgroundAudio.postMessage({ action: "resume" });
                    },
                    stop: function () {
                        window.webkit.messageHandlers.backgroundAudio.postMessage({ action: "stop" });
                    }
                };
            })();
            """,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        contentController.addUserScript(bridgeScript)
        contentController.add(context.coordinator, name: "backgroundAudio")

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
        private let audioPlayer: BackgroundAudioPlayer

        init(audioPlayer: BackgroundAudioPlayer) {
            self.audioPlayer = audioPlayer
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.name == "backgroundAudio",
                  message.frameInfo.isMainFrame,
                  message.frameInfo.request.url?.host == "youtube-lite-kappa.vercel.app",
                  let body = message.body as? [String: Any],
                  let action = body["action"] as? String else { return }

            Task { @MainActor in
                switch action {
                case "play":
                    guard let url = body["url"] as? String else { return }
                    let title = body["title"] as? String ?? "Audio"
                    let artist = body["artist"] as? String ?? ""
                    audioPlayer.playExternal(urlString: url, title: title, artist: artist)
                case "pause":
                    audioPlayer.pause()
                case "resume":
                    audioPlayer.resume()
                case "stop":
                    audioPlayer.stop()
                default:
                    break
                }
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
