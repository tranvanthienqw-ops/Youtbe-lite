import React, { useEffect, useState } from 'react';
import { Film, Play, Search, LoaderCircle, AlertCircle, X, ExternalLink } from 'lucide-react';

const SOURCES = [
  { id: 'archive', label: 'Internet Archive', title: 'Internet Archive', detail: 'Public-domain and community-uploaded films', endpoint: '/api/archive-movies', key: 'movies' },
  { id: 'youtube', label: 'YouTube', title: 'YouTube full-length uploads', detail: 'Official uploads and free-to-watch films', endpoint: '/api/search', key: 'videos' },
  { id: 'dailymotion', label: 'Dailymotion', title: 'Dailymotion', detail: 'Movies and long-form video uploads', endpoint: '/api/dailymotion-movies', key: 'movies' },
  { id: 'peertube', label: 'PeerTube', title: 'PeerTube network', detail: 'Search across public, healthy PeerTube servers', endpoint: '/api/peertube-movies', key: 'movies' },
  { id: 'nasa', label: 'NASA', title: 'NASA Image and Video Library', detail: 'Free NASA films, mission documentaries and footage', endpoint: '/api/nasa-movies', key: 'movies' },
  { id: 'commons', label: 'Wikimedia', title: 'Wikimedia Commons', detail: 'Open-license video files with in-page playback', endpoint: '/api/commons-movies', key: 'movies' }
];

function normalizeItems(source, payload) {
  const data = payload[source.key] || [];
  if (source.id === 'youtube') {
    return data.filter(item => item.videoId).map(item => ({
      ...item,
      id: item.videoId,
      creator: item.author || 'YouTube creator',
      thumbnail: item.videoThumbnails?.[0]?.url || 'https://i.ytimg.com/vi/' + item.videoId + '/hqdefault.jpg'
    }));
  }
  return data;
}

function sourceQuery(source, query) {
  const term = source.id === 'youtube' || source.id === 'dailymotion'
    ? query + ' full movie official'
    : query;
  const endpoint = source.endpoint + '?q=' + encodeURIComponent(term) + (source.id === 'archive' ? '&page=1' : '');
  return endpoint;
}

function formatDuration(seconds) {
  const n = Number(seconds || 0);
  if (!n) return '';
  const hours = Math.floor(n / 3600);
  const minutes = Math.floor((n % 3600) / 60);
  const remainder = n % 60;
  return hours ? hours + ':' + String(minutes).padStart(2, '0') + ':' + String(remainder).padStart(2, '0')
    : minutes + ':' + String(remainder).padStart(2, '0');
}

function makeEmbedUrl(item, source) {
  if (source === 'youtube') return 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(item.videoId) + '?autoplay=1&playsinline=1&rel=0';
  if (source === 'archive') return item.embedUrl;
  if (source === 'dailymotion') return item.embedUrl;
  if (source === 'peertube') {
    const url = new URL(item.embedUrl);
    url.searchParams.set('autoplay', '1');
    return url.href;
  }
  return '';
}

export default function MoviesPage() {
  const [query, setQuery] = useState('public domain movies');
  const [activeQuery, setActiveQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('all');
  const [results, setResults] = useState({});
  const [errors, setErrors] = useState({});
  const [playing, setPlaying] = useState(null);
  const [playerError, setPlayerError] = useState('');

  async function searchMovies(term = query) {
    const clean = String(term || '').trim();
    if (!clean) return;
    setQuery(clean);
    setActiveQuery(clean);
    setLoading(true);
    setPlaying(null);
    setPlayerError('');
    const outcomes = await Promise.allSettled(SOURCES.map(async source => {
      const response = await fetch(sourceQuery(source, clean));
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || source.label + ' search failed');
      return { id: source.id, items: normalizeItems(source, payload) };
    }));
    const nextResults = {};
    const nextErrors = {};
    outcomes.forEach((outcome, index) => {
      const id = SOURCES[index].id;
      if (outcome.status === 'fulfilled') nextResults[id] = outcome.value.items;
      else {
        nextResults[id] = [];
        nextErrors[id] = outcome.reason?.message || 'Source unavailable';
      }
    });
    setResults(nextResults);
    setErrors(nextErrors);
    setLoading(false);
  }

  useEffect(() => {
    searchMovies('public domain movies');
  }, []);

  const visibleSources = SOURCES.filter(source => filter === 'all' || filter === source.id);
  const totalResults = Object.values(results).reduce((sum, list) => sum + list.length, 0);
  const playingSource = playing ? SOURCES.find(source => source.id === playing.source) : null;
  const embedded = playing && ['archive', 'youtube', 'dailymotion', 'peertube'].includes(playing.source);

  return (
    <section className="movies-page movies-page-expanded">
      <div className="hero movies-hero">
        <div>
          <div className="eyebrow"><span /> FREE MOVIE SOURCES</div>
          <h1>Movies <span>inside.</span></h1>
          <p>Search multiple free video libraries and play supported sources right here.</p>
        </div>
        <div className="heroicon"><Film size={42} /></div>
      </div>

      <form className="movie-search" onSubmit={event => { event.preventDefault(); searchMovies(); }}>
        <Search size={19} />
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search movie title, genre, actor..." aria-label="Search movies" />
        <button type="submit" disabled={loading}>{loading ? <LoaderCircle className="spin" /> : <Search size={18} />} Search</button>
      </form>

      <div className="movie-source-tabs movie-source-tabs-expanded">
        <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')} type="button">All sources</button>
        {SOURCES.map(source => (
          <button key={source.id} className={filter === source.id ? 'active' : ''} onClick={() => setFilter(source.id)} type="button">
            {source.label}
            {results[source.id]?.length ? <small>{results[source.id].length}</small> : null}
          </button>
        ))}
      </div>

      {playing && (
        <div className="movie-inline-player">
          <div className="movie-player-head">
            <div><b>{playing.title}</b><small>{playingSource?.label || 'Movie source'}</small></div>
            <button type="button" onClick={() => { setPlaying(null); setPlayerError(''); }} aria-label="Close player"><X /></button>
          </div>
          <div className="movie-frame">
            {embedded ? (
              <iframe
                src={makeEmbedUrl(playing, playing.source)}
                title={playing.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            ) : (
              <video
                key={playing.videoUrl}
                src={playing.videoUrl}
                poster={playing.thumbnail || undefined}
                controls
                autoPlay
                playsInline
                preload="metadata"
                onError={() => setPlayerError('This browser could not play this video format. Open the source details to check available formats.')}
              />
            )}
          </div>
          <div className="movie-player-credit">
            <span>{playing.creator || playing.author || playingSource?.label}</span>
            {playing.license && <span>License: {playing.license}</span>}
            {playing.sourcePage && <a href={playing.sourcePage} target="_blank" rel="noreferrer">Source details <ExternalLink size={13} /></a>}
          </div>
          {playerError && <div className="state error">{playerError}</div>}
        </div>
      )}

      <div className="movie-results-summary">
        <div><h2>{activeQuery ? 'Results for: ' + activeQuery : 'Search free films'}</h2><p>{loading ? 'Searching all enabled sources...' : totalResults + ' playable results across ' + SOURCES.length + ' sources'}</p></div>
        {loading && <LoaderCircle className="spin" size={20} />}
      </div>

      {visibleSources.map(source => {
        const items = results[source.id] || [];
        const error = errors[source.id];
        return (
          <section className="movie-results-section" key={source.id}>
            <div className="movie-results-heading">
              <div><h3>{source.title}</h3><p>{source.detail}</p></div>
              <span className={error ? 'movie-source-status unavailable' : items.length ? 'movie-source-status available' : 'movie-source-status'}>{loading ? 'Searching' : error ? 'Unavailable' : items.length + ' found'}</span>
            </div>
            {error ? <p className="movie-empty">{error}</p> : items.length ? (
              <div className="movie-results-grid">
                {items.map(item => (
                  <article className="movie-result-card movie-result-card-expanded" key={source.id + '-' + (item.id || item.videoId)}>
                    {item.thumbnail ? <img className="movie-result-thumb" src={item.thumbnail} alt="" loading="lazy" /> : <div className="movie-result-art"><Film size={28} /></div>}
                    <div className="movie-result-copy">
                      <b>{item.title}</b>
                      <span>{[item.creator || item.author, item.year, formatDuration(item.duration || item.lengthSeconds)].filter(Boolean).join(' · ')}</span>
                      {item.license && <small>{item.license}</small>}
                      <button type="button" onClick={() => { setPlaying({ ...item, source: source.id }); setPlayerError(''); }}><Play size={15} fill="currentColor" /> Play here</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : <p className="movie-empty">{loading ? 'Searching this source...' : activeQuery ? 'No results from this source for this search.' : 'Search for a movie to begin.'}</p>}
          </section>
        );
      })}

      <div className="movie-note">
        <AlertCircle size={17} />
        <span>Sources include community uploads and open media. Availability, video formats, licenses, regional access and embedding rules vary by title. Some results are documentaries or short films rather than feature-length movies; check the source details before reuse.</span>
      </div>
    </section>
  );
}
