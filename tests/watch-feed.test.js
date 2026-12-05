import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWatchQuery, mergeWatchVideos, getActiveVideoIndex, shouldLoadMoreVideos, filterUnseenVideos } from '../src/watchFeedUtils.js';

const video = (videoId, title = videoId) => ({ videoId, title });

test('buildWatchQuery combines title and creator and tolerates missing fields', () => {
  assert.equal(buildWatchQuery({ title: 'Night Drive', author: 'Artist' }), 'Night Drive Artist');
  assert.equal(buildWatchQuery({ title: 'Night Drive' }), 'Night Drive');
  assert.equal(buildWatchQuery({}), '');
  assert.equal(buildWatchQuery(null), '');
});

test('mergeWatchVideos keeps the selected video first and deduplicates related/search results', () => {
  const seed = video('seed');
  const result = mergeWatchVideos(seed, [video('r1'), video('seed'), video('r2')], [video('r2'), video('s1')]);
  assert.deepEqual(result.map(item => item.videoId), ['seed', 'r1', 'r2', 's1']);
});

test('mergeWatchVideos ignores malformed entries and supports no seed', () => {
  assert.deepEqual(mergeWatchVideos(null, [null, {}, video('a')], [video('a'), video('b')]).map(v => v.videoId), ['a', 'b']);
});

test('getActiveVideoIndex maps scroll position to a bounded slide index', () => {
  assert.equal(getActiveVideoIndex(0, 600, 4), 0);
  assert.equal(getActiveVideoIndex(610, 600, 4), 1);
  assert.equal(getActiveVideoIndex(9999, 600, 4), 3);
  assert.equal(getActiveVideoIndex(300, 0, 4), 3);
  assert.equal(getActiveVideoIndex(0, 600, 0), 0);
});

test('shouldLoadMoreVideos activates near the end only when more pages exist', () => {
  assert.equal(shouldLoadMoreVideos(7, 10, true), true);
  assert.equal(shouldLoadMoreVideos(6, 10, true), false);
  assert.equal(shouldLoadMoreVideos(9, 10, false), false);
  assert.equal(shouldLoadMoreVideos(0, 0, true), false);
});

test('filterUnseenVideos removes duplicate IDs and entries without IDs', () => {
  const seen = new Set(['already']);
  assert.deepEqual(filterUnseenVideos([video('already'), video('new'), {}, null], seen).map(v => v.videoId), ['new']);
});
