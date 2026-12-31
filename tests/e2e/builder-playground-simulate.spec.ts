import { expect, test } from '@playwright/test';

// "Simulate in Playground" hands the builder draft to the Playground. The demo
// server only simulates the bundled sample services and their endpoints, so it
// answered a draft (the default template included, or one that reuses a
// sample's name) with 404 and the walkthrough stopped at step 1.
for (const [label, slug, price] of [
  ['the default template', null, '0.05'],
  ['a draft that reuses a sample service name', 'open-meteo-weather', '0.25'],
] as const) {
  test(`${label} can be simulated end to end in the Playground`, async ({ page }) => {
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    const serverCalls: string[] = [];
    page.on('request', (req) => { if (req.url().includes('/api/mock-x402/')) serverCalls.push(req.url()); });
    await page.goto('/');
    await page.getByRole('button', { name: /Manifest Builder/ }).first().click();
    const slugField = page.getByLabel(/SERVICE SLUG/);
    await expect(slugField).toHaveValue('agent-reasoning-engine');
    if (slug) await slugField.fill(slug);
    await page.getByLabel('Price USD:').first().fill(price);
    await page.getByRole('button', { name: /Simulate in Playground/ }).click();

    await page.getByRole('button', { name: '1. Send Call (No Auth)' }).click();
    await expect(page.getByText(/builder draft is simulated in your browser/)).toBeVisible();
    await expect(page.getByText(/Challenge rejected/)).toHaveCount(0);
    await expect(page.getByText(new RegExp(`authorization of \\$${price.replace('.', '\\.')}`))).toBeVisible();
    await page.getByRole('button', { name: '2. Sign Authorization' }).click();
    await page.getByRole('button', { name: '3. Run Simulation' }).click();
    await expect(page.getByRole('button', { name: 'Simulation complete ✓' })).toBeVisible();
    expect(serverCalls).toEqual([]);
  });
}
