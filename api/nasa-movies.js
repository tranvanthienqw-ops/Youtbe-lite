const UA = 'YouTubeFuture/1.3 (+https://youtube-lite-kappa.vercel.app)';
const NASA_API = 'https://images-api.nasa.gov';

export function chooseMp4(manifest) {
  if (!Array.isArray(manifest)) return '';
  const files = manifest.filter(value => typeof value === 'string' && /\.mp4(?:$|\?)/i.test(value));
  const preferred = files.find(value => /~large\.mp4(?:$|\?)/i.test(value))
    || files.find(value => /~medium\.mp4(?:$|\?)/i.test(value))
    || files.find(value => /~mobile\.mp4(?:$|\?)/i.test(value))
    || files.find(value => /~small\.mp4(?:$|\?)/i.test(value))
    || files.find(value => /~orig\.mp4(?:$|\?)/i.test(value))
    || files[0];
  if (!preferred) return '';
  try {
    const url = new URL(preferred);
    if (url.hostname !== 'images-assets.nasa.gov') return '';
    url.protocol = 'https:';
    return url.href;
  } catch {
    return '';
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const q = String(req.query?.q || '').trim().slice(0, 120);
  if (!q) return res.status(400).json({ error: 'Enter a movie title or keyword.' });

  try {
    const params = new URLSearchParams({ q, media_type: 'video', page_size: '12' });
    const response = await fetch(NASA_API + '/search?' + params.toString(), {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('NASA search returned ' + response.status);
    const data = await response.json();
    const items = (data.collection?.items || []).slice(0, 10);
    const attempts = await Promise.allSettled(items.map(async item => {
      const manifestUrl = new URL(item.href);
      if (manifestUrl.protocol !== 'https:' && manifestUrl.protocol !== 'http:') return null;
      if (manifestUrl.hostname !== 'images-assets.nasa.gov') return null;
      manifestUrl.protocol = 'https:';
      const manifestResponse = await fetch(manifestUrl.href, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(7000)
      });
      if (!manifestResponse.ok) throw new Error('NASA media manifest returned ' + manifestResponse.status);
      const manifest = await manifestResponse.json();
      const videoUrl = chooseMp4(manifest);
      if (!videoUrl) return null;
      const meta = item.data?.[0] || {};
      const thumbnail = item.links?.find(link => link.render === 'image' && /~large\.jpg/i.test(link.href))?.href
        || item.links?.find(link => link.render === 'image')?.href
        || '';
      return {
        id: meta.nasa_id || manifestUrl.href,
        title: meta.title || 'NASA video',
        creator: meta.center || 'NASA',
        description: meta.description || '',
        year: (meta.date_created || '').slice(0, 4),
        thumbnail: thumbnail.replace(/^http:/, 'https:'),
        videoUrl,
        sourcePage: 'https://images.nasa.gov/details/' + encodeURIComponent(meta.nasa_id || ''),
        provider: 'NASA'
      };
    }));
    const movies = attempts.filter(result => result.status === 'fulfilled' && result.value).map(result => result.value);
    return res.status(200).json({ source: 'NASA Image and Video Library', total: data.collection?.metadata?.total_hits || movies.length, movies });
  } catch (error) {
    return res.status(502).json({ source: 'NASA', error: error.message || 'NASA video search is temporarily unavailable.' });
  }
}
