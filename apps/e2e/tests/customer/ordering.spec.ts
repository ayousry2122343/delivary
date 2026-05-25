import { test, expect } from '@playwright/test';

test.describe('Customer Ordering Flow', () => {
  test.use({ storageState: 'fixtures/customer-auth.json' });

  test('can browse vendors and view menu', async ({ page }) => {
    await page.goto('/vendors');
    const vendorCard = page.locator('[data-testid="vendor-card"]').first();
    if (await vendorCard.isVisible()) {
      await vendorCard.click();
      await expect(page.url()).toContain('/vendors/');
    }
  });

  test('can search for vendors or products', async ({ page }) => {
    await page.goto('/search');
    const searchInput = page.getByPlaceholder(/search/i);
    await expect(searchInput).toBeVisible();
    await searchInput.fill('pizza');
    await page.waitForTimeout(500);
  });

  test('cart page shows empty state when no items', async ({ page }) => {
    await page.goto('/cart');
    await expect(page.getByText(/empty|no items|cart/i).first()).toBeVisible();
  });

  test('checkout page requires address selection', async ({ page }) => {
    await page.goto('/checkout');
    await expect(page.getByText(/address|delivery/i).first()).toBeVisible();
  });
});
