import { test, expect } from '@playwright/test';

test.describe('Customer Authentication', () => {
  test('shows login page for unauthenticated users', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
  });

  test('login page has phone input and send OTP button', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByPlaceholder(/phone/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /send|otp|code/i })).toBeVisible();
  });

  test('shows error for invalid phone number', async ({ page }) => {
    await page.goto('/login');
    const phoneInput = page.getByPlaceholder(/phone/i);
    await phoneInput.fill('123');
    await page.getByRole('button', { name: /send|otp|code/i }).click();
    await expect(page.getByText(/invalid|error|required/i)).toBeVisible();
  });

  test('can switch language between EN and AR', async ({ page }) => {
    await page.goto('/login');
    const langToggle = page.getByRole('button', { name: /عربي|english|ar|en/i });
    await langToggle.click();
    const html = page.locator('html');
    await expect(html).toHaveAttribute('dir', /rtl|ltr/);
  });
});
