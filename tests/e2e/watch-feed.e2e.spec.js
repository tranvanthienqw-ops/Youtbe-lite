import { test, expect } from '@playwright/test';

const video = (videoId, title, author = 'Test Artist') => ({
  videoId, title, author, viewCount: 1200, lengthSeconds: 120,
  videoThumbnails: [{ url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` }]
});

async function mockVideoApis(page) {
  const seed = video('seedvideo01', 'Selected topic - Original video');
  await page.route('**/api/trending**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ videos: [], source: 'test' })
  }));
  await page.route('**/api/related**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ videos: [video('relatedvid1', 'Related video one'), video('relatedvid2', 'Related video two')] })
  }));
  await page.route('**/api/search**', route => {
    const url = new URL(route.request().url());
    const q = url.searchParams.get('q') || '';
    const pageNumber = Number(url.searchParams.get('page') || 1);
    let videos = [];
    let hasMore = false;
    if (q === 'test topic') videos = [seed];
    else if (q.includes('Selected topic')) {
      if (pageNumber === 1) { videos = [video('relatedvid2', 'Duplicate related result'), video('searchvid01', 'Topic search suggestion')]; hasMore = true; }
      if (pageNumber === 2) { videos = [video('searchvid02', 'More topic suggestion'), video('searchvid03', 'Another topic suggestion')]; hasMore = false; }
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ videos, hasMore, continuation: null, source: 'mock' }) });
  });
}

test('Home search opens Watch with selected video and related continuous feed', async ({ page }) => {
  await mockVideoApis(page);
  await page.goto('/');

  const search = page.getByRole('textbox', { name: 'Search' });
  await search.fill('test topic');
  await search.press('Enter');

  const selectedResult = page.getByRole('button', { name: 'Selected topic - Original video' });
  await expect(selectedResult).toBeVisible();
  await selectedResult.click();

  await expect(page.getByLabel('Vertical video feed')).toBeVisible();
  const firstPlayer = page.getByTitle('Selected topic - Original video');
  await expect(firstPlayer).toBeVisible();
  await expect.poll(async () => firstPlayer.getAttribute('src')).toContain('autoplay=1');
  await expect.poll(async () => firstPlayer.getAttribute('src')).toContain('mute=1');
  await expect(page.locator('.swipe-counter').first()).toContainText('1 /');
  await page.getByRole('button', { name: 'Unmute' }).first().click();
  await expect.poll(async () => page.getByTitle('Selected topic - Original video').getAttribute('src')).toContain('enablejsapi=1');
  await expect(page.getByTitle('Selected topic - Original video')).toHaveAttribute('src', /mute=1/);
  await expect(page.getByRole('button', { name: 'Tap to play with sound' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mute' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add favorite' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'More playback options' }).first()).toBeVisible();

  const feed = page.locator('.swipe-feed');
  await expect.poll(async () => feed.locator('.swipe-slide').count()).toBeGreaterThanOrEqual(4);
  await feed.evaluate(node => { node.scrollTop = node.clientHeight; node.dispatchEvent(new Event('scroll')); });
  await expect(page.getByTitle('Related video one')).toBeVisible();
  await expect.poll(async () => page.getByTitle('Related video one').getAttribute('src')).toContain('autoplay=1');
  await expect.poll(async () => page.getByTitle('Related video one').getAttribute('src')).toContain('mute=1');
  await expect.poll(async () => page.getByTitle('Related video one').getAttribute('src')).toContain('mute=1');

  await expect.poll(async () => feed.locator('.swipe-slide').count()).toBeGreaterThanOrEqual(6);
  await expect(page.getByText('More topic suggestion')).toBeVisible();
  await expect(page.getByText('Another topic suggestion')).toBeVisible();
});
