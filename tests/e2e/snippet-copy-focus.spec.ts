import { expect, test } from '@playwright/test';

test('snippet copy retains focus and ignores repeated activation during a write', async ({ page }) => {
  await page.route('**/api/probe/**', route => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: () => new Promise<void>(resolve => {
        const root = document.documentElement;
        root.dataset.writes = String(Number(root.dataset.writes ?? 0) + 1);
        window.addEventListener('finish-copy', () => resolve(), { once: true });
      }),
    } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Details & Spec' }).first().click();
  const copy = page.getByTitle('Copy snippet');
  await copy.press('Enter');
  await expect(copy).toContainText('Copying');
  await expect(copy).toBeDisabled();
  // A native disabled button may lose focus while pending; it must still
  // ignore keyboard activation until the clipboard write settles.
  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute('data-writes', '1');
  await page.evaluate(() => window.dispatchEvent(new Event('finish-copy')));
  await expect(copy).toContainText('Copied');
  await expect(copy).toBeEnabled();
  await expect(copy).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-writes', '2');
  await page.evaluate(() => window.dispatchEvent(new Event('finish-copy')));
  await expect(copy).toContainText('Copied');
});

test('snippet copy does not reclaim focus if the user moves it while the write is pending', async ({ page }) => {
  await page.route('**/api/probe/**', route => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: () => new Promise<void>(resolve => {
        window.addEventListener('finish-copy', () => resolve(), { once: true });
      }),
    } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Details & Spec' }).first().click();
  const copy = page.getByTitle('Copy snippet');
  await copy.press('Enter');
  await expect(copy).toBeDisabled();

  const other = page.getByRole('button', { name: 'TypeScript' });
  await other.focus();
  await expect(other).toBeFocused();

  await page.evaluate(() => window.dispatchEvent(new Event('finish-copy')));
  await expect(copy).toBeEnabled();
  await expect(other).toBeFocused();
});
