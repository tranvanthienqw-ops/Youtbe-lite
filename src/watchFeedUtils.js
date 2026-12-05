export function buildWatchQuery(video) {
  return [video?.title, video?.author].filter(Boolean).join(' ').trim();
}

export function mergeWatchVideos(seed, related = [], searched = []) {
  const seen = new Set(seed?.videoId ? [seed.videoId] : []);
  const merged = [];
  for (const video of [...related, ...searched]) {
    if (!video?.videoId || seen.has(video.videoId)) continue;
    seen.add(video.videoId);
    merged.push(video);
  }
  return seed?.videoId ? [seed, ...merged] : merged;
}

export function getActiveVideoIndex(scrollTop, clientHeight, videoCount) {
  if (!videoCount) return 0;
  return Math.max(0, Math.min(videoCount - 1, Math.round(scrollTop / Math.max(1, clientHeight))));
}

export function shouldLoadMoreVideos(activeIndex, videoCount, hasMore) {
  return videoCount > 0 && hasMore && activeIndex >= videoCount - 3;
}

export function filterUnseenVideos(videos = [], seen = new Set()) {
  return videos.filter(video => video?.videoId && !seen.has(video.videoId));
}
