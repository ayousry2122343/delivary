import { test, expect } from '@playwright/test';

test.describe('Admin Dashboard', () => {
  test.use({ storageState: 'fixtures/admin-auth.json' });

  test('dashboard shows KPI cards', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/orders|revenue|customers|vendors/i).first()).toBeVisible();
  });

  test('sidebar navigation is visible', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('navigation')).toBeVisible();
  });

  test('can navigate to orders list', async ({ page }) => {
    await page.goto('/orders');
    await expect(page.getByText(/orders/i).first()).toBeVisible();
  });

  test('can navigate to vendors list', async ({ page }) => {
    await page.goto('/vendors');
    await expect(page.getByText(/vendors/i).first()).toBeVisible();
  });
});
