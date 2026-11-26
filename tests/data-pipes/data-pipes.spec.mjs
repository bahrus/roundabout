import { test, expect } from '@playwright/test';

test('Data pipes - roundabout() merge and on_*_assign compact', async ({ page }) => {
    await page.goto('./tests/data-pipes/roundabout-data-pipes.html');
    await expect(page.locator('#target')).toHaveAttribute('mark', 'good');
});

test('Data pipes - makeRoundaboutReady + roundaboutSync, and roundaboutSync unprepared', async ({ page }) => {
    await page.goto('./tests/data-pipes/sync-data-pipes.html');
    await expect(page.locator('#ready')).toHaveAttribute('mark', 'good');
    await expect(page.locator('#fallback')).toHaveAttribute('mark', 'good');
});

test('Data pipes - function pipes only do not load dataPipes.js', async ({ page }) => {
    const requested = [];
    page.on('request', request => requested.push(request.url()));
    await page.goto('./tests/data-pipes/function-pipes-only.html');
    await expect(page.locator('#target')).toHaveAttribute('mark', 'good');
    expect(requested.filter(url => url.includes('dataPipes'))).toEqual([]);
});
