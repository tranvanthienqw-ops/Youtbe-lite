import test from 'node:test';
import assert from 'node:assert/strict';
import relatedHandler from '../api/related.js';
import searchHandler from '../api/search.js';

function responseRecorder() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  };
}

function request(method = 'GET', query = {}) { return { method, query }; }

test('integration: related endpoint rejects invalid IDs without calling providers', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('should not be called'); };
  try {
    const res = responseRecorder();
    await relatedHandler(request('GET', { id: 'bad-id' }), res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /Invalid video ID/);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('integration: related endpoint normalizes provider videos and excludes the seed', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => [
      { type: 'video', videoId: 'abcdefghijk', title: 'Related clip', author: 'Creator', viewCount: 123, lengthSeconds: 90 },
      { type: 'video', videoId: 'seed1234567', title: 'Seed duplicate' },
      { type: 'channel', author: 'Not a video' },
      { type: 'video', title: 'Missing ID' }
    ]
  });
  try {
    const res = responseRecorder();
    await relatedHandler(request('GET', { id: 'seed1234567' }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.videos.length, 1);
    assert.deepEqual(res.body.videos[0], {
      videoId: 'abcdefghijk', title: 'Related clip', author: 'Creator',
      viewCount: 123, lengthSeconds: 90,
      videoThumbnails: [{ url: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg' }]
    });
  } finally { globalThis.fetch = originalFetch; }
});

test('integration: related endpoint enforces GET', async () => {
  const res = responseRecorder();
  await relatedHandler(request('POST', { id: 'seed1234567' }), res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
});

test('integration: search endpoint validates method and empty query before network access', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('should not be called'); };
  try {
    const methodRes = responseRecorder();
    await searchHandler(request('POST', { q: 'music' }), methodRes);
    assert.equal(methodRes.statusCode, 405);
    assert.equal(methodRes.headers.Allow, 'GET');

    const queryRes = responseRecorder();
    await searchHandler(request('GET', { q: '   ' }), queryRes);
    assert.equal(queryRes.statusCode, 400);
    assert.match(queryRes.body.error, /search term/i);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('integration: search endpoint rejects malformed continuation tokens', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('should not be called'); };
  try {
    const res = responseRecorder();
    await searchHandler(request('GET', { q: 'music', continuation: '{bad json' }), res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.error, /continuation/i);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = originalFetch; }
});
