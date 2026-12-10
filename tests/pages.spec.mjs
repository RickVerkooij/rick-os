import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const root = new URL('../dist/rick-os/', import.meta.url);
const apps = readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name);

test('Pages levert uitsluitend de publieke site', async ({ request }) => {
  expect(apps).toContain('recepten');
  for (const path of ['', 'notes.html', 'versie.json']) {
    expect((await request.get(path)).ok()).toBe(true);
  }
  for (const path of ['AGENTS.md', '.git/config', 'package.json', 'tests/pages.spec.mjs']) {
    expect((await request.get(path)).status()).toBe(404);
  }
});

for (const app of apps) {
  test(`${app} start rechtstreeks en offline binnen de eigen scope`, async ({ page, context, request, baseURL }) => {
    const url = new URL(`${app}/`, baseURL);
    const response = await request.get(new URL('manifest.webmanifest', url).href);
    expect(response.ok()).toBe(true);
    const manifest = await response.json();
    expect(manifest.name).toBeTruthy();
    expect(manifest.display).toBe('standalone');
    for (const property of ['id', 'start_url', 'scope']) {
      expect(new URL(manifest[property], url).href).toBe(url.href);
    }
    for (const size of ['192x192', '512x512']) {
      const icon = manifest.icons.find(icon => icon.sizes.split(' ').includes(size));
      expect(icon).toBeTruthy();
      const image = new URL(icon.src, url);
      expect(image.href.startsWith(url.href)).toBe(true);
      expect((await request.get(image.href)).ok()).toBe(true);
    }
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url.href);
    const touchIcon = page.locator('link[rel="apple-touch-icon"]').first();
    const touchURL = new URL(await touchIcon.getAttribute('href'), url);
    expect(touchURL.href.startsWith(url.href)).toBe(true);
    expect((await request.get(touchURL.href)).ok()).toBe(true);
    await expect(page).toHaveTitle(new RegExp(manifest.name));
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
      .toBe(new URL('sw.js', url).href);
    const result = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(reg => reg.scope));
    expect(result).toEqual([url.href]);
    await context.setOffline(true);
    expect((await page.reload()).ok()).toBe(true);
    await expect(page.locator('h1')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
