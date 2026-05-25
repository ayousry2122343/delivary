import { test, expect } from '@playwright/test';

test.describe('Customer Navigation', () => {
  test.use({ storageState: 'fixtures/customer-auth.json' });

  test('home page shows category cards and vendor grid', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/food|grocery|pharmacy/i).first()).toBeVisible();
  });

  test('can navigate to vendors page', async ({ page }) => {
    await page.goto('/vendors');
    await expect(page.getByText(/all|food|grocery/i).first()).toBeVisible();
  });

  test('bottom navigation is visible on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');
    await expect(page.getByRole('navigation')).toBeVisible();
  });

  test('can navigate to profile page', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.getByText(/profile|account/i).first()).toBeVisible();
  });

  test('can navigate to orders page', async ({ page }) => {
    await page.goto('/orders');
    await expect(page.getByText(/orders|active|past/i).first()).toBeVisible();
  });
});
