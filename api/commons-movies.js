const UA = 'YouTubeFuture/1.3 (+https://youtube-lite-kappa.vercel.app)';

function cleanMeta(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim().slice(0, 400);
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
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: 'filetype:video ' + q,
      gsrlimit: '18',
      prop: 'imageinfo',
      iiprop: 'url|mime|size|extmetadata',
      iiurlwidth: '480'
    });
    const response = await fetch('https://commons.wikimedia.org/w/api.php?' + params.toString(), {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) throw new Error('Wikimedia Commons returned ' + response.status);
    const data = await response.json();
    const pages = Object.values(data.query?.pages || {});
    const movies = pages.map(page => {
      const info = page.imageinfo?.[0];
      if (!info || !/^video\/(mp4|webm)$/i.test(info.mime || '')) return null;
      let videoUrl;
      try {
        const url = new URL(info.url);
        if (url.hostname !== 'upload.wikimedia.org' || url.protocol !== 'https:') return null;
        videoUrl = url.href;
      } catch { return null; }
      const meta = info.extmetadata || {};
      return {
        id: String(page.pageid),
        title: String(page.title || '').replace(/^File:/, ''),
        creator: cleanMeta(meta.Artist?.value || meta.Credit?.value || 'Wikimedia Commons contributor'),
        license: cleanMeta(meta.LicenseShortName?.value || meta.UsageTerms?.value || ''),
        thumbnail: info.thumburl || '',
        videoUrl,
        sourcePage: info.descriptionurl || 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(page.title || ''),
        provider: 'Wikimedia Commons',
        mime: info.mime,
        size: Number(info.size || 0)
      };
    }).filter(Boolean).sort((a, b) => (a.mime === 'video/mp4' ? 0 : 1) - (b.mime === 'video/mp4' ? 0 : 1));
    return res.status(200).json({ source: 'Wikimedia Commons', total: movies.length, movies });
  } catch (error) {
    return res.status(502).json({ source: 'Wikimedia Commons', error: error.message || 'Commons video search is temporarily unavailable.' });
  }
}

export { cleanMeta };
