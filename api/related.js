const INSTANCES = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://invidious.tiekoetter.com',
  'https://yt.chocolatemoo53.com'
];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';

function normalize(item) {
  if (!item?.videoId || item.type && item.type !== 'video') return null;
  return {
    videoId: item.videoId,
    title: item.title || 'Video YouTube',
    author: item.author || item.authorName || 'Kênh YouTube',
    viewCount: Number(item.viewCount || 0),
    lengthSeconds: Number(item.lengthSeconds || 0),
    videoThumbnails: [{
      url: item.videoThumbnails?.find(t => t.quality === 'medium')?.url ||
        item.videoThumbnails?.at(-1)?.url ||
        'https://i.ytimg.com/vi/' + item.videoId + '/hqdefault.jpg'
    }]
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const id = String(req.query?.id || '').trim();
  if (!/^[\w-]{11}$/.test(id)) return res.status(400).json({ error: 'Video ID không hợp lệ.' });

  const attempts = INSTANCES.map(async base => {
    const response = await fetch(base + '/api/v1/videos/' + id + '/related', {
      headers: { 'User-Agent': UA, 'Accept': 'application/json' },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('Related API unavailable');
    const payload = await response.json();
    const videos = (Array.isArray(payload) ? payload : [])
      .map(normalize).filter(Boolean)
      .filter(video => video.videoId !== id)
      .slice(0, 12);
    if (!videos.length) throw new Error('No related videos');
    return videos;
  });
  const results = await Promise.allSettled(attempts);
  const match = results.find(result => result.status === 'fulfilled');
  if (match) return res.status(200).json({ videos: match.value, source: 'Invidious' });
  return res.status(200).json({ videos: [], source: null, message: 'Chưa lấy được video tương tự.' });
}
