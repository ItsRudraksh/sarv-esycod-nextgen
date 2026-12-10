import { expect, test, type Page } from '@playwright/test';

const MOCK_USER = {
  id: 1,
  username: 'admin@sarvbiolabs.com',
  email: 'admin@sarvbiolabs.com',
  displayName: 'Sarv QA Admin',
  groupCode: 'ADMIN',
  canApproveProduct: true,
  canApproveBatch: true,
  canPrintLabel: true,
  canPrintPacking: true,
  canReprint: true,
};

async function mockPhase1Apis(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/api/v1/dev/status')) {
      return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({}) });
    }
    if (url.includes('/api/v1/auth/me')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_USER) });
    }
    if (url.includes('/api/v1/dashboard/summary')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          products: 1,
          manufacturers: 1,
          users: 2,
          uoms: 2,
          batchesForProduction: 0,
          batchesForQa: 0,
          batchesApproved: 1,
          activeChecklists: 1,
        }),
      });
    }
    if (url.includes('/api/v1/users')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([MOCK_USER]) });
    }
    if (url.includes('/api/v1/manufacturers')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 1, name: 'M/s Sarv Biolabs Private Limited', drugLicenseNo: 'S-MNB/08/07', isActive: true }]),
      });
    }
    if (url.includes('/api/v1/uoms')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 1, code: 'KGS', name: 'Kilograms' }]) });
    }
    if (url.includes('/api/v1/product-types')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 1, name: 'API' }]) });
    }
    if (url.includes('/api/v1/container-types')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 1, name: 'HDPE Drum' }]) });
    }
    if (url.includes('/api/v1/products')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 1, code: 'COL-01', name: 'Colchicine IP', upic: '1234567890123456789', approvedOn: '2026-12-01T00:00:00Z' }]),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
  });
}

test.describe('Phase 3.5 Live In-Browser Phase Test Runner', () => {
  test('triggers Phase 1 live test from Dashboard HUD and passes with zero horizontal overflow', async ({ page }) => {
    await mockPhase1Apis(page);

    await page.goto('/');
    await expect(page.getByRole('button', { name: /test full \(ph 1–[345]\)/i })).toBeVisible();
    const p1Btn = page.getByRole('button', { name: 'Test Phase 1' });
    await expect(p1Btn).toBeVisible();

    const dashOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(dashOverflow).toBe(true);

    await p1Btn.click();

    const hud = page.getByTestId('live-test-hud');
    await expect(hud).toBeVisible();
    await expect(hud.getByText(/all live checks verified/i)).toBeVisible({ timeout: 20000 });

    const finalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(finalOverflow).toBe(true);
  });
});
