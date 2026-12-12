import { test, expect } from '@playwright/test';

test('RoundaboutFeature - assignFrom is loaded before the element is defined', async ({ page }) => {
    // A slow network, for this one module
    await page.route('**/assign-gingerly/assignFrom.js', async route => {
        await new Promise(resolve => setTimeout(resolve, 1500));
        await route.continue();
    });
    await page.goto('./tests/feature-starting-values/preload-assign-from.html');
    const target = page.locator('#target');
    await expect(target).toHaveAttribute('mark', /good|bad/, { timeout: 10000 });
    await expect(target).toHaveAttribute('mark', 'good', { timeout: 1 });
});
