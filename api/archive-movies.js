const UA = 'YouTubeFuture/1.2 (+https://youtube-lite-kappa.vercel.app)';
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const q = String(req.query?.q || '').trim().slice(0, 120);
  if (!q) return res.status(400).json({ error: 'Enter a movie title or keyword.' });
  try {
    const safeTerms = q.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 8).join(' ');
    const params = new URLSearchParams();
    params.set('q', 'mediatype:movies AND title:(' + safeTerms + ') AND NOT title:(trailer OR teaser OR excerpt OR preview OR sample OR test OR demo)');
    params.append('fl[]', 'identifier');
    params.append('fl[]', 'title');
    params.append('fl[]', 'creator');
    params.append('fl[]', 'year');
    params.append('fl[]', 'description');
    params.append('fl[]', 'licenseurl');
    params.set('rows', '30');
    params.set('page', String(Math.max(1, Math.min(10, Number(req.query?.page) || 1))));
    params.set('output', 'json');
    params.set('sort[]', 'downloads desc');
    const response = await fetch('https://archive.org/advancedsearch.php?' + params.toString(), {
      headers: { 'User-Agent': UA, 'Accept': 'application/json' },
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) throw new Error('Internet Archive returned ' + response.status);
    const data = await response.json();
    const docs = (data.response?.docs || []).filter(item => item.identifier && item.title);
    return res.status(200).json({
      source: 'Internet Archive',
      total: data.response?.numFound || 0,
      movies: docs.map(item => ({
        id: item.identifier,
        title: Array.isArray(item.title) ? item.title[0] : item.title,
        creator: Array.isArray(item.creator) ? item.creator.join(', ') : (item.creator || 'Internet Archive contributor'),
        year: item.year || '',
        description: Array.isArray(item.description) ? item.description[0] : (item.description || ''),
        license: item.licenseurl || '',
        embedUrl: 'https://archive.org/embed/' + encodeURIComponent(item.identifier)
      }))
    });
  } catch (error) {
    return res.status(502).json({ error: error.message || 'Movie archive search is temporarily unavailable.' });
  }
}