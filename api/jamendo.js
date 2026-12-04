export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  const q = String(req.query.q || '').trim().slice(0, 100);
  if (!q) return res.status(400).json({ error: 'Vui lòng nhập tên bài hát hoặc nghệ sĩ.' });
  const clientId = '7b9b4e4e';
  const url = new URL('https://api.jamendo.com/v3.0/tracks/');
  url.search = new URLSearchParams({
    client_id: clientId, format: 'json', limit: '30', search: q,
    audioformat: 'mp32', include: 'licenses', type: 'single albumtrack'
  }).toString();
  try {
    const response = await fetch(url, { headers: { 'User-Agent': 'YouTubeLite/1.2' } });
    if (!response.ok) throw new Error('Jamendo HTTP ' + response.status);
    const data = await response.json();
    if (data.headers?.status !== 'success') throw new Error(data.headers?.error_message || 'Jamendo API error');
    const tracks = (data.results || []).filter(t => t.audio).map(t => ({
      id: t.id, name: t.name, artist: t.artist_name, duration: t.duration,
      image: t.album_image || t.image, audio: t.audio, url: t.shareurl,
      license: t.license_ccurl, licenses: t.licenses || {},
      contentIdFree: t.content_id_free
    }));
    return res.status(200).json({ tracks });
  } catch (error) {
    return res.status(502).json({ error: error.message || 'Không thể kết nối Jamendo.' });
  }
}
