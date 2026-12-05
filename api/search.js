const FALLBACK_INSTANCES = [
  'https://yt.chocolatemoo53.com',
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://invidious.tiekoetter.com'
];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const timeoutFetch = (url, ms = 10000, extra = {}) => fetch(url, {
  headers: { 'User-Agent': UA, 'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8', ...extra },
  signal: AbortSignal.timeout(ms)
});

function extractInitialData(html) {
  const marker = html.indexOf('ytInitialData');
  if (marker < 0) throw new Error('YouTube search data not found');
  const start = html.indexOf('{', marker);
  if (start < 0) throw new Error('YouTube search data is invalid');
  let depth = 0, quoted = false, escaped = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (quoted) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') quoted = false;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(html.slice(start, i + 1));
  }
  throw new Error('YouTube search data is incomplete');
}

function collectVideoRenderers(root) {
  const found = [], stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (node.videoRenderer?.videoId) found.push(node.videoRenderer);
    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') stack.push(value);
    }
  }
  return found;
}

function textOf(value) {
  if (!value) return '';
  if (value.simpleText) return value.simpleText;
  return (value.runs || []).map(run => run.text || '').join('');
}

function fromYouTubeRenderer(item) {
  const thumbs = item.thumbnail?.thumbnails || [];
  const title = textOf(item.title) || 'YouTube video';
  const author = textOf(item.ownerText) || textOf(item.shortBylineText) || 'YouTube channel';
  const durationText = textOf(item.lengthText);
  const parts = durationText.split(':').map(Number);
  const lengthSeconds = parts.length ? parts.reduce((total, n) => total * 60 + (Number.isFinite(n) ? n : 0), 0) : 0;
  const viewText = textOf(item.viewCountText);
  const digits = viewText.replace(/[^0-9]/g, '');
  return {
    videoId: item.videoId,
    title,
    author,
    viewCount: Number(digits || 0),
    lengthSeconds,
    videoThumbnails: [{ url: thumbs.at(-1)?.url || 'https://i.ytimg.com/vi/' + item.videoId + '/hqdefault.jpg' }]
  };
}

async function searchYouTube(q, language = 'vi') {
  const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) + '&gl=VN&hl=' + language;
  const response = await timeoutFetch(url, 12000);
  if (!response.ok) throw new Error('YouTube returned ' + response.status);
  const html = await response.text();
  const data = extractInitialData(html);
  const videos = collectVideoRenderers(data).map(fromYouTubeRenderer).filter(v => v.videoId).slice(0, 24);
  const apiKey = html.match(/"INNERTUBE_API_KEY":"([^"]+)/)?.[1];
  const clientVersion = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)/)?.[1] || '2.20261202.10.00';
  const token = findContinuationToken(data);
  if (!videos.length && !token && language === 'vi') return searchYouTube(q, 'en');
  return { videos, source: 'YouTube', continuation: token && apiKey ? { token, apiKey, clientVersion } : null };
}

function findContinuationToken(root) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    const token = node.continuationCommand?.token || node.nextContinuationData?.continuation || node.continuationEndpoint?.continuationCommand?.token;
    if (token) return token;
    for (const value of Object.values(node)) if (value && typeof value === 'object') stack.push(value);
  }
  return null;
}

async function searchYouTubeContinuation(cursor) {
  let token = cursor.token;
  let videos = [];
  let nextToken = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch('https://www.youtube.com/youtubei/v1/search?key=' + encodeURIComponent(cursor.apiKey), {
      method: 'POST',
      headers: { 'User-Agent': UA, 'Content-Type': 'application/json', 'Origin': 'https://www.youtube.com', 'Referer': 'https://www.youtube.com/' },
      body: JSON.stringify({ context: { client: { clientName: 'WEB', clientVersion: cursor.clientVersion || '2.20261202.10.00' } }, continuation: token }),
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error('YouTube continuation returned ' + response.status);
    const payload = await response.json();
    videos = collectVideoRenderers(payload).map(fromYouTubeRenderer).filter(v => v.videoId).slice(0, 24);
    nextToken = findContinuationToken(payload);
    if (videos.length || !nextToken) break;
    token = nextToken;
  }
  return { videos, source: 'YouTube', continuation: nextToken ? { ...cursor, token: nextToken } : null };
}

async function searchInvidious(q, page = 1) {
  let instances = FALLBACK_INSTANCES;
  try {
    const registryRes = await timeoutFetch('https://api.invidious.io/instances.json?sort_by=health', 3500);
    if (registryRes.ok) {
      const registry = await registryRes.json();
      const live = (Array.isArray(registry) ? registry : [])
        .filter(([host, meta]) => meta?.type === 'https' && meta?.api === true && meta?.monitor?.last_status === 200 && !host.endsWith('.onion'))
        .slice(0, 8)
        .map(([, meta]) => meta.uri);
      instances = [...new Set([...live, ...FALLBACK_INSTANCES])].slice(0, 10);
    }
  } catch {}

  const attempts = instances.map(async base => {
    const url = base + '/api/v1/search?q=' + encodeURIComponent(q) + '&type=video&page=' + page + '&region=VN';
    const response = await timeoutFetch(url, 8500);
    if (!response.ok) throw new Error(base + ' returned ' + response.status);
    const payload = await response.json();
    const videos = (Array.isArray(payload) ? payload : [])
      .filter(item => item.type === 'video' && item.videoId)
      .slice(0, 24)
      .map(item => ({
        videoId: item.videoId,
        title: item.title || 'YouTube video',
        author: item.author || item.authorName || 'YouTube channel',
        viewCount: Number(item.viewCount || 0),
        lengthSeconds: Number(item.lengthSeconds || 0),
        videoThumbnails: [{ url: item.videoThumbnails?.find(thumb => thumb.quality === 'medium')?.url || item.videoThumbnails?.[0]?.url || 'https://i.ytimg.com/vi/' + item.videoId + '/hqdefault.jpg' }]
      }));
    return { videos, source: new URL(base).hostname };
  });
  const results = await Promise.allSettled(attempts);
  const success = results.find(result => result.status === 'fulfilled' && result.value.videos.length);
  if (success) return success.value;
  return { videos: [], source: 'Invidious' };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const q = String(req.query?.q || '').trim().slice(0, 180);
  const page = Math.max(1, Math.min(100, Number.parseInt(req.query?.page || '1', 10) || 1));
  if (!q) return res.status(400).json({ error: 'Please enter a search term.' });

  try {
    let result;
    let cursor = null;
    if (req.query?.continuation) {
      try { cursor = JSON.parse(String(req.query.continuation)); } catch { return res.status(400).json({ error: 'Invalid continuation token.' }); }
      if (!cursor?.token || !cursor?.apiKey) return res.status(400).json({ error: 'Invalid continuation token.' });
      result = await searchYouTubeContinuation(cursor);
    }
    else if (page > 1) result = await searchInvidious(q, page);
    else {
      try { result = await searchYouTube(q); }
      catch { result = await searchInvidious(q, 1); }
      // Occasionally YouTube returns a continuation shell before the first batch of video cards.
      // Consume that first continuation so the client never receives an empty first page.
      if (!(result.videos || []).length && result.continuation) result = await searchYouTubeContinuation(result.continuation);
    }
    return res.status(200).json({ ...result, page, hasMore: (result.videos || []).length > 0 && (result.continuation ? true : (result.videos || []).length >= 18) });
  } catch {
    return res.status(503).json({
      error: 'Search sources are unavailable right now. Please try again in a few minutes.',
      fallbackUrl: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q)
    });
  }
}
