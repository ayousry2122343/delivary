import { test, expect } from '@playwright/test';

test.describe('Admin Authentication', () => {
  test('shows login page for unauthenticated admin', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText(/login|sign in/i).first()).toBeVisible();
  });

  test('login form has email and password fields', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByLabel(/password/i)).toBeVisible();
  });

  test('shows validation error for empty submit', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /login|sign in/i }).click();
    await expect(page.getByText(/required|invalid/i).first()).toBeVisible();
  });
});
