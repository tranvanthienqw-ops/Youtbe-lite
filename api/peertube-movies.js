const UA = 'YouTubeFuture/1.3 (+https://youtube-lite-kappa.vercel.app)';
const REGISTRY = 'https://instances.joinpeertube.org/api/v1/instances?count=18&sort=-totalVideos&healthy=true';
const CURATED = ['tilvids.com', 'spectra.video', 'peertube.cpy.re'];

function validHost(host) {
  return typeof host === 'string' && /^[a-z0-9.-]+$/i.test(host) && host.includes('.') && !host.startsWith('.') && !host.endsWith('.');
}

function normalizeVideo(item) {
  if (!item || !item.name || !item.url || !item.embedPath || item.nsfw === true || item.isLive === true) return null;
  if (item.privacy && item.privacy.id !== 1) return null;
  let pageUrl;
  try { pageUrl = new URL(item.url); } catch { return null; }
  if (pageUrl.protocol !== 'https:' || !validHost(pageUrl.hostname)) return null;
  let embedUrl;
  try { embedUrl = new URL(item.embedPath, pageUrl.origin); } catch { return null; }
  if (embedUrl.protocol !== 'https:' || embedUrl.hostname !== pageUrl.hostname || !embedUrl.pathname.includes('/videos/embed/')) return null;
  const thumb = item.thumbnails?.find(value => value.width >= 480)?.fileUrl || item.thumbnails?.[0]?.fileUrl || (item.thumbnailPath ? new URL(item.thumbnailPath, pageUrl.origin).href : '');
  return {
    id: item.uuid || pageUrl.pathname,
    title: item.name,
    creator: item.account?.displayName || item.account?.name || 'PeerTube creator',
    duration: Number(item.duration || 0),
    thumbnail: thumb,
    embedUrl: embedUrl.href,
    sourcePage: pageUrl.href,
    license: item.licence?.label || '',
    description: item.truncatedDescription || item.description || '',
    provider: 'PeerTube'
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=360');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const q = String(req.query?.q || '').trim().slice(0, 120);
  if (!q) return res.status(400).json({ error: 'Enter a movie title or keyword.' });

  try {
    let registryHosts = [];
    try {
      const registryResponse = await fetch(REGISTRY, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(4000)
      });
      if (registryResponse.ok) {
        const registry = await registryResponse.json();
        registryHosts = (registry.data || [])
          .filter(instance => validHost(instance.host) && Number(instance.health || 0) >= 70 && Number(instance.totalVideos || 0) >= 1000 && instance.isNSFW !== true)
          .slice(0, 6)
          .map(instance => instance.host);
      }
    } catch {}

    const hosts = [...new Set([...CURATED, ...registryHosts])].slice(0, 8);
    const attempts = await Promise.allSettled(hosts.map(async host => {
      const params = new URLSearchParams({ search: q, count: '10', sort: '-match', nsfw: 'false' });
      const response = await fetch('https://' + host + '/api/v1/search/videos?' + params.toString(), {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(6500)
      });
      if (!response.ok) throw new Error(host + ' returned ' + response.status);
      const data = await response.json();
      return (data.data || []).map(normalizeVideo).filter(Boolean);
    }));

    const fulfilled = attempts.filter(result => result.status === 'fulfilled');
    if (!fulfilled.length) throw new Error('No PeerTube instances are responding.');
    const seen = new Set();
    const movies = fulfilled.flatMap(result => result.value).filter(item => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    }).slice(0, 32);
    return res.status(200).json({ source: 'PeerTube', instancesChecked: hosts.length, movies });
  } catch (error) {
    return res.status(502).json({ source: 'PeerTube', error: error.message || 'PeerTube search is temporarily unavailable.' });
  }
}

export { normalizeVideo, validHost };
