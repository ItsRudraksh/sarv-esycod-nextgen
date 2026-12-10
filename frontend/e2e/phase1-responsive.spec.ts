import { expect, test } from '@playwright/test';

test.describe('Phase 1 Responsive & iPhone Duo Smoke Suite', () => {
  test('login page renders cleanly with zero horizontal overflow and >=44px touch targets', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/me', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          title: 'Unauthorized',
          status: 401,
          detail: 'Not signed in',
        }),
      });
    });

    await page.goto('/login');

    await expect(page.getByRole('heading', { name: /sign in to esycod/i })).toBeVisible();
    await expect(page.getByLabel(/work email/i)).toBeVisible();
    await expect(page.getByLabel(/^password$/i)).toBeVisible();

    const submitButton = page.getByRole('button', { name: /sign in/i });
    await expect(submitButton).toBeVisible();

    const submitBox = await submitButton.boundingBox();
    expect(submitBox).not.toBeNull();
    expect(submitBox!.height).toBeGreaterThanOrEqual(44);

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));

    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });
});
