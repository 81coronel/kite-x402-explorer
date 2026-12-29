import { expect, test } from '@playwright/test';

test('service details wraps Tab at both ends and Escape restores the opener', async ({ page }) => {
  await page.route('**/api/probe/**', route => route.abort());
  await page.goto('/');
  const opener = page.getByRole('button', { name: 'Details & Spec' }).first();
  await opener.click();
  const dialog = page.getByRole('dialog');
  const close = dialog.getByRole('button', { name: 'Close service details' });
  const copy = dialog.getByTitle('Copy snippet');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(copy).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});
