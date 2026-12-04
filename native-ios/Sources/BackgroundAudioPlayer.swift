import Foundation
import Combine
import AVFoundation
import MediaPlayer

@MainActor
final class BackgroundAudioPlayer: ObservableObject {
    @Published private(set) var currentTrack: JamendoTrack?
    @Published private(set) var externalTitle: String?
    @Published private(set) var externalArtist: String?
    @Published private(set) var isPlaying = false

    private var player: AVPlayer?
    private var endObserver: NSObjectProtocol?

    var hasCurrentItem: Bool { currentTrack != nil || externalTitle != nil }
    var nowPlayingTitle: String { currentTrack?.name ?? externalTitle ?? "" }
    var nowPlayingArtist: String { currentTrack?.artist_name ?? externalArtist ?? "" }

    init() {
        configureRemoteCommands()
    }

    func play(_ track: JamendoTrack) {
        guard let rawURL = track.audio, let url = URL(string: rawURL) else { return }
        start(url: url, title: track.name, artist: track.artist_name, jamendoTrack: track)
    }

    // Called only for HTTPS audio URLs supplied by a trusted, licensed source.
    func playExternal(urlString: String, title: String, artist: String) {
        guard let url = URL(string: urlString),
              url.scheme?.lowercased() == "https",
              let host = url.host, !host.isEmpty,
              !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            return
        }
        start(url: url, title: title, artist: artist, jamendoTrack: nil)
    }

    private func start(url: URL, title: String, artist: String, jamendoTrack: JamendoTrack?) {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [])
            try session.setActive(true)
        } catch {
            NSLog("Audio session error: %@", error.localizedDescription)
            return
        }

        if let endObserver { NotificationCenter.default.removeObserver(endObserver) }
        currentTrack = jamendoTrack
        externalTitle = jamendoTrack == nil ? title : nil
        externalArtist = jamendoTrack == nil ? artist : nil

        let item = AVPlayerItem(url: url)
        player = AVPlayer(playerItem: item)
        player?.play()
        isPlaying = true
        updateNowPlaying()

        endObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: item,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor in
                self?.isPlaying = false
                self?.updateNowPlaying()
            }
        }
    }

    func togglePlayback() {
        guard let player else { return }
        if isPlaying { player.pause() } else { player.play() }
        isPlaying.toggle()
        updateNowPlaying()
    }

    func pause() {
        guard isPlaying else { return }
        player?.pause()
        isPlaying = false
        updateNowPlaying()
    }

    func resume() {
        guard player != nil, !isPlaying else { return }
        player?.play()
        isPlaying = true
        updateNowPlaying()
    }

    func stop() {
        player?.pause()
        player = nil
        currentTrack = nil
        externalTitle = nil
        externalArtist = nil
        isPlaying = false
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func updateNowPlaying() {
        guard hasCurrentItem else { return }
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: nowPlayingTitle,
            MPMediaItemPropertyArtist: nowPlayingArtist,
            MPNowPlayingInfoPropertyPlaybackRate: isPlaying ? 1.0 : 0.0
        ]
    }

    private func configureRemoteCommands() {
        let center = MPRemoteCommandCenter.shared()
        center.playCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.resume() }
            return .success
        }
        center.pauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.pause() }
            return .success
        }
        center.togglePlayPauseCommand.addTarget { [weak self] _ in
            Task { @MainActor in self?.togglePlayback() }
            return .success
        }
    }

    deinit {
        if let endObserver { NotificationCenter.default.removeObserver(endObserver) }
    }
}
