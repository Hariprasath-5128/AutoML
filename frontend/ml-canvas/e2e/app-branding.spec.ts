import { test, expect } from '@playwright/test';
import { mockBackend } from './fixtures/mockApi';

for (const width of [1440, 390]) {
  test(`application branding and placeholder logo at ${width}px`, async ({ page }, testInfo) => {
    await mockBackend(page);
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => localStorage.setItem('automl-theme', 'light'));
    const mediaRequests: string[] = [];
    page.on('request', request => { if (/\.(mp4|webm)(\?|$)/.test(request.url())) mediaRequests.push(request.url()); });
    let finishLoading!: () => void;
    const loading = new Promise<void>(resolve => { finishLoading = resolve; });
    await page.route('**/data/api/sources', async route => {
      await loading;
      await route.fulfill({ json: { sources: [] } });
    });
    await page.goto('/data');
    await expect(page).toHaveTitle('AutoML');
    const status = page.getByRole('status').filter({ hasText: 'Loading datasets...' });
    await expect(status.locator('video')).toHaveCount(0);
    await expect(status.locator('img')).toBeVisible();
    expect(mediaRequests).toEqual([]);

    const favicon = page.locator('link[rel="icon"]');
    await expect(favicon).toHaveAttribute('type', 'image/svg+xml');

    if (width < 768) await page.getByRole('button', { name: 'Open navigation menu' }).click();
    const sidebar = page.locator('#app-sidebar');
    const logo = sidebar.getByRole('img', { name: 'AutoML logo', exact: true });
    await expect(logo).toBeVisible();
    await sidebar.getByRole('button', { name: 'Switch to dark mode' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.screenshot({ path: testInfo.outputPath('navigation-dark.png') });
    if (width < 768) await page.getByRole('button', { name: 'Close navigation menu' }).click();

    finishLoading();
    await expect(status).toHaveCount(0);
  });
}
