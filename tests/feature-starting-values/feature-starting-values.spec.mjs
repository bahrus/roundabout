import { test, expect } from '@playwright/test';

const pages = {
    'a property set right after whenDefined is kept': 'set-after-define',
    'an attribute beats a default, synchronously, every time': 'attribute-beats-default',
    'a property set before define is kept': 'set-before-define',
    'merges triggered by defaults run': 'merges-run',
    'with protocols, defaults are resolved and attributes still win': 'protocols',
};

for (const [name, file] of Object.entries(pages)) {
    test(`RoundaboutFeature starting values - ${name}`, async ({ page }) => {
        await page.goto(`./tests/feature-starting-values/${file}.html`);
        const target = page.locator('#target');
        await expect(target).toHaveAttribute('mark', /good|bad/);
        await expect(target).toHaveAttribute('mark', 'good', { timeout: 1 });
    });
}
