const UA = 'YouTubeFuture/1.3 (+https://youtube-lite-kappa.vercel.app)';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=240, stale-while-revalidate=480');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const q = String(req.query?.q || '').trim().slice(0, 120);
  if (!q) return res.status(400).json({ error: 'Enter a movie title or keyword.' });

  try {
    const params = new URLSearchParams({
      search: q,
      fields: 'id,title,duration,thumbnail_360_url,owner.screenname',
      limit: '24',
      sort: 'relevance'
    });
    const response = await fetch('https://api.dailymotion.com/videos?' + params.toString(), {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) throw new Error('Dailymotion returned ' + response.status);
    const data = await response.json();
    const movies = (data.list || []).filter(item => item?.id && item?.title).map(item => ({
      id: item.id,
      videoId: item.id,
      title: item.title,
      creator: item['owner.screenname'] || 'Dailymotion creator',
      duration: Number(item.duration || 0),
      thumbnail: item.thumbnail_360_url || '',
      embedUrl: 'https://geo.dailymotion.com/player/xfh28.html?video=' + encodeURIComponent(item.id),
      sourcePage: 'https://www.dailymotion.com/video/' + encodeURIComponent(item.id)
    }));
    return res.status(200).json({ source: 'Dailymotion', total: data.total || movies.length, movies });
  } catch (error) {
    return res.status(502).json({ source: 'Dailymotion', error: error.message || 'Dailymotion search is temporarily unavailable.' });
  }
}
