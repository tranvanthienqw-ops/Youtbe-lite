import test from 'node:test';
import assert from 'node:assert/strict';

import archiveHandler from '../api/archive-movies.js';
import youtubeHandler from '../api/search.js';
import dailymotionHandler from '../api/dailymotion-movies.js';
import peertubeHandler, { normalizeVideo, validHost } from '../api/peertube-movies.js';
import nasaHandler, { chooseMp4 } from '../api/nasa-movies.js';
import commonsHandler, { cleanMeta } from '../api/commons-movies.js';

function mockResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => String(body)
  };
}

function makeRequest(method = 'GET', q = 'Big Buck Bunny') {
  return { method, query: q === undefined ? {} : { q } };
}

function makeResponse() {
  return {
    code: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

async function invoke(handler, req) {
  const res = makeResponse();
  await handler(req, res);
  return res;
}

function replaceFetch(fn) {
  const original = globalThis.fetch;
  globalThis.fetch = fn;
  return () => { globalThis.fetch = original; };
}

const handlers = [
  ['Internet Archive', archiveHandler],
  ['YouTube', youtubeHandler],
  ['Dailymotion', dailymotionHandler],
  ['PeerTube', peertubeHandler],
  ['NASA', nasaHandler],
  ['Wikimedia Commons', commonsHandler]
];

for (const [name, handler] of handlers) {
  test(name + ' rejects unsupported HTTP methods', async () => {
    const result = await invoke(handler, makeRequest('POST'));
    assert.equal(result.code, 405);
    assert.match(result.body.error, /Method not allowed/i);
  });

  test(name + ' rejects an empty search term', async () => {
    const result = await invoke(handler, makeRequest('GET', ''));
    assert.equal(result.code, 400);
    assert.ok(result.body.error);
  });
}

test('Internet Archive maps search results to embeddable film records', async () => {
  const restore = replaceFetch(async url => {
    assert.match(String(url), /archive\.org\/advancedsearch\.php/);
    return mockResponse({ response: { numFound: 1, docs: [{ identifier: 'big-buck-bunny', title: 'Big Buck Bunny', creator: ['Blender'], year: 2008, licenseurl: 'https://creativecommons.org/licenses/by/3.0/' }] } });
  });
  try {
    const result = await invoke(archiveHandler, makeRequest());
    assert.equal(result.code, 200);
    assert.equal(result.body.movies.length, 1);
    assert.equal(result.body.movies[0].id, 'big-buck-bunny');
    assert.equal(result.body.movies[0].embedUrl, 'https://archive.org/embed/big-buck-bunny');
  } finally { restore(); }
});

test('YouTube maps a first-page result to an iframe-ready video ID', async () => {
  const initialData = {
    contents: {
      items: [{
        videoRenderer: {
          videoId: 'yt123456789',
          title: { simpleText: 'Public Domain Feature Film' },
          ownerText: { simpleText: 'Open Films' },
          lengthText: { simpleText: '1:45:00' },
          thumbnail: { thumbnails: [{ url: 'https://i.ytimg.com/vi/yt123456789/hqdefault.jpg' }] },
          viewCountText: { simpleText: '12,345 views' }
        }
      }]
    }
  };
  const restore = replaceFetch(async url => {
    assert.match(String(url), /youtube\.com\/results/);
    return { ...mockResponse('var ytInitialData = ' + JSON.stringify(initialData) + ';'), text: async () => 'var ytInitialData = ' + JSON.stringify(initialData) + ';' };
  });
  try {
    const result = await invoke(youtubeHandler, makeRequest());
    assert.equal(result.code, 200);
    assert.equal(result.body.videos[0].videoId, 'yt123456789');
    assert.equal(result.body.videos[0].lengthSeconds, 6300);
  } finally { restore(); }
});

test('Dailymotion maps public search results to its embed player', async () => {
  const restore = replaceFetch(async url => {
    assert.match(String(url), /api\.dailymotion\.com\/videos/);
    return mockResponse({ total: 1, list: [{ id: 'x5kxn8', title: 'Big Buck Bunny', duration: 597, thumbnail_360_url: 'https://cdn.example/thumb.jpg', 'owner.screenname': 'Blender' }] });
  });
  try {
    const result = await invoke(dailymotionHandler, makeRequest());
    assert.equal(result.code, 200);
    assert.equal(result.body.movies[0].videoId, 'x5kxn8');
    assert.match(result.body.movies[0].embedUrl, /geo\.dailymotion\.com\/player\/xfh28\.html\?video=x5kxn8/);
  } finally { restore(); }
});

test('PeerTube discovers healthy servers and returns safe public embed URLs', async () => {
  const restore = replaceFetch(async url => {
    const target = new URL(String(url));
    if (target.hostname === 'instances.joinpeertube.org') {
      return mockResponse({ data: [{ host: 'unit.peertube.test', health: 100, totalVideos: 5000, isNSFW: false }] });
    }
    if (target.hostname === 'unit.peertube.test') {
      return mockResponse({ data: [{
        uuid: 'peer-uuid-1',
        name: 'Open Short Film',
        url: 'https://unit.peertube.test/videos/watch/peer-uuid-1',
        embedPath: '/videos/embed/peer-short-id',
        privacy: { id: 1 },
        nsfw: false,
        isLive: false,
        duration: 1200,
        thumbnails: [{ width: 600, fileUrl: 'https://unit.peertube.test/thumb.jpg' }],
        licence: { label: 'Creative Commons' },
        account: { displayName: 'Film Channel' }
      }] });
    }
    return mockResponse({ data: [] });
  });
  try {
    const result = await invoke(peertubeHandler, makeRequest());
    assert.equal(result.code, 200);
    const item = result.body.movies.find(movie => movie.id === 'peer-uuid-1');
    assert.ok(item);
    assert.equal(item.embedUrl, 'https://unit.peertube.test/videos/embed/peer-short-id');
    assert.equal(item.license, 'Creative Commons');
  } finally { restore(); }
});

test('PeerTube rejects unsafe hostnames and private or insecure embed targets', () => {
  assert.equal(validHost('valid.example.org'), true);
  assert.equal(validHost('bad host'), false);
  assert.equal(normalizeVideo({
    name: 'Unsafe video',
    url: 'https://safe.example.org/videos/watch/id',
    embedPath: 'https://evil.example.org/videos/embed/id',
    privacy: { id: 1 }
  }), null);
  assert.equal(normalizeVideo({
    name: 'Private video',
    url: 'https://safe.example.org/videos/watch/id',
    embedPath: '/videos/embed/id',
    privacy: { id: 2 }
  }), null);
});

test('NASA resolves a searchable video to a playable HTTPS MP4', async () => {
  const restore = replaceFetch(async url => {
    if (String(url).startsWith('https://images-api.nasa.gov/search')) {
      return mockResponse({
        collection: {
          metadata: { total_hits: 1 },
          items: [{
            href: 'https://images-assets.nasa.gov/video/test-id/collection.json',
            data: [{ nasa_id: 'TEST-123', title: 'NASA Test Film', center: 'NASA', date_created: '2024-01-01T00:00:00Z', description: 'Test description' }],
            links: [{ rel: 'alternate', render: 'image', href: 'https://images-assets.nasa.gov/video/test-id/test~large.jpg' }]
          }]
        }
      });
    }
    assert.match(String(url), /images-assets\.nasa\.gov\/video\/test-id\/collection\.json/);
    return mockResponse([
      'http://images-assets.nasa.gov/video/test-id/test~small.mp4',
      'http://images-assets.nasa.gov/video/test-id/test~large.mp4',
      'http://images-assets.nasa.gov/video/test-id/test.srt'
    ]);
  });
  try {
    const result = await invoke(nasaHandler, makeRequest());
    assert.equal(result.code, 200);
    assert.equal(result.body.movies[0].id, 'TEST-123');
    assert.equal(result.body.movies[0].videoUrl, 'https://images-assets.nasa.gov/video/test-id/test~large.mp4');
  } finally { restore(); }
});

test('NASA MP4 selection prefers a large file and refuses foreign hosts', () => {
  assert.match(chooseMp4(['https://images-assets.nasa.gov/a~small.mp4', 'http://images-assets.nasa.gov/a~large.mp4']), /~large\.mp4$/);
  assert.equal(chooseMp4(['https://evil.example/a~large.mp4']), '');
});

test('Wikimedia Commons keeps playable MP4/WebM files and excludes still images', async () => {
  const restore = replaceFetch(async url => {
    assert.match(String(url), /commons\.wikimedia\.org\/w\/api\.php/);
    return mockResponse({
      query: {
        pages: {
          1: { pageid: 1, title: 'File:Open_Film.webm', imageinfo: [{
            url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Open_Film.webm',
            thumburl: 'https://upload.wikimedia.org/thumb.jpg',
            descriptionurl: 'https://commons.wikimedia.org/wiki/File:Open_Film.webm',
            mime: 'video/webm',
            size: 12345,
            extmetadata: { Artist: { value: 'Open Artist' }, LicenseShortName: { value: 'CC BY-SA' } }
          }] },
          2: { pageid: 2, title: 'File:Still.jpg', imageinfo: [{ url: 'https://upload.wikimedia.org/still.jpg', mime: 'image/jpeg' }] },
          3: { pageid: 3, title: 'File:Film.mp4', imageinfo: [{
            url: 'https://upload.wikimedia.org/wikipedia/commons/b/b1/Film.mp4',
            mime: 'video/mp4',
            extmetadata: {}
          }] }
        }
      }
    });
  });
  try {
    const result = await invoke(commonsHandler, makeRequest());
    assert.equal(result.code, 200);
    assert.equal(result.body.movies.length, 2);
    assert.equal(result.body.movies[0].mime, 'video/mp4');
    assert.equal(result.body.movies[1].license, 'CC BY-SA');
  } finally { restore(); }
});

test('Wikimedia Commons metadata cleanup strips HTML and normalizes entities', () => {
  assert.equal(cleanMeta('<b>Open</b> &amp; Free'), 'Open & Free');
});
