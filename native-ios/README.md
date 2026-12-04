# YouTube Lite — iOS Native

Native iOS companion for the existing YouTube Lite PWA.

## Features in this scaffold
- YouTube Lite website displayed in WKWebView.
- Native Jamendo track search.
- AVPlayer playback using Jamendo's returned audio stream URL.
- AVAudioSession playback category and Background Audio capability.
- Lock Screen / Control Center metadata and play/pause commands.
- A restricted WKWebView-to-native bridge for HTTPS audio streams from the app's own page. The bridge accepts play, pause, resume, and stop actions and hands the stream to AVPlayer.

## Web-to-native audio bridge

The main page at `youtube-lite-kappa.vercel.app` can call:

```js
window.YouTubeFutureBackgroundAudio.play({
  url: "https://licensed-provider.example/audio-stream.mp3",
  title: "Track title",
  artist: "Artist name"
});
window.YouTubeFutureBackgroundAudio.pause();
window.YouTubeFutureBackgroundAudio.resume();
window.YouTubeFutureBackgroundAudio.stop();
```

Only use direct HTTPS audio URLs that the provider permits the app to play. The native bridge checks that messages come from the app's main page and rejects non-HTTPS URLs. YouTube video IDs and embed URLs are not audio stream URLs and cannot be passed to this bridge.

## Build requirements
- macOS with Xcode 15 or newer.
- XcodeGen: `brew install xcodegen`
- Apple ID for signing. A free Personal Team can be used for development installs, subject to Apple's provisioning limits.

## Generate and open
```bash
cd native-ios
xcodegen generate
open YouTubeLite.xcodeproj
```

Select the YouTubeLite target, set your Apple Development Team under Signing & Capabilities, connect your iPhone, then Build & Run.

## Important
- The native WKWebView activates the iOS playback audio session after a user interaction and enables inline media playback; this requests background audio support for compatible embedded media. YouTube embeds remain subject to YouTube and iOS playback restrictions, so lock-screen playback is not guaranteed for every video.
- iOS may stop playback if the user force-quits the app.
- The Jamendo Client ID is public application configuration. Never embed a Jamendo Client Secret in the app.
- Verify each track's license and Jamendo's current API/usage terms before redistribution or commercial use.
- This directory is source scaffolding only; an IPA has not been built or signed on Windows.
