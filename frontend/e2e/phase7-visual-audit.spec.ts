import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_ROOT = path.resolve(__dirname, '../audit-screenshots');

const EMAIL = process.env.ESYCOD_E2E_EMAIL ?? 'itsupport@sarvbiolabs.com';
const PASSWORD = process.env.ESYCOD_E2E_PASSWORD ?? 'SarvDev@2026!';

const BREAKPOINTS = [
  { name: 'mobile', width: 382, height: 580 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

interface AuditEntry {
  screen: string;
  route: string;
  theme: 'light' | 'dark';
  breakpoint: string;
  width: number;
  height: number;
  scrollWidth: number;
  innerWidth: number;
  hasHorizontalOverflow: boolean;
  consoleErrors: string[];
  file: string;
}

test.describe('Phase 7 Full-App Visual Audit Screenshot Capture', () => {
  test.setTimeout(180_000);

  test('capture all screens across mobile, tablet, desktop (plus dark mode)', async ({ browser, baseURL }) => {
    const origin = baseURL ?? 'http://localhost:5173';
    fs.mkdirSync(OUT_ROOT, { recursive: true });
    for (const bp of BREAKPOINTS) {
      fs.mkdirSync(path.join(OUT_ROOT, bp.name), { recursive: true });
    }

    const manifest: AuditEntry[] = [];

    // 1. Capture unauthenticated /login across all 3 breakpoints
    for (const bp of BREAKPOINTS) {
      const ctx = await browser.newContext({ viewport: { width: bp.width, height: bp.height } });
      const page = await ctx.newPage();
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      await page.goto(`${origin}/login`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(350);

      const dims = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      const relFile = `${bp.name}/01-login.png`;
      await page.screenshot({ path: path.join(OUT_ROOT, relFile), fullPage: true });
      manifest.push({
        screen: '01-login',
        route: '/login',
        theme: 'light',
        breakpoint: bp.name,
        width: bp.width,
        height: bp.height,
        scrollWidth: dims.scrollWidth,
        innerWidth: dims.innerWidth,
        hasHorizontalOverflow: dims.scrollWidth > dims.innerWidth + 1,
        consoleErrors,
        file: relFile,
      });
      await ctx.close();
    }

    // 2. Authenticate once and discover live batchId + SSCC for print/scan/public-verify
    const authCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await authCtx.newPage();
    await page.goto(`${origin}/login`, { waitUntil: 'networkidle' });
    await page.locator('input[type="email"], input[name="email"]').first().fill(EMAIL);
    await page.locator('input[type="password"], input[name="password"]').first().fill(PASSWORD);
    await page.locator('button[type="submit"]').first().click();
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 15_000 });
    await page.waitForLoadState('networkidle');

    const discovered = await page.evaluate(async () => {
      let batchId = 1;
      let sscc = 'AAICS6960Q01N7L2P7I';
      try {
        const res = await fetch('/api/v1/batches');
        if (res.ok) {
          const list = (await res.json()) as Array<{ id: number; status: number }>;
          const preferred = list.find((b) => b.status === 4) ?? list.find((b) => b.status === 3) ?? list[0];
          if (preferred) {
            batchId = preferred.id;
            const detailRes = await fetch(`/api/v1/batches/${batchId}`);
            if (detailRes.ok) {
              const detail = (await detailRes.json()) as { containers?: Array<{ sscc?: string }> };
              if (detail.containers?.[0]?.sscc) {
                sscc = detail.containers[0].sscc;
              }
            }
          }
        }
      } catch {
        // Fallback defaults
      }
      return { batchId, sscc };
    });

    const screens: Array<{ name: string; route: string }> = [
      { name: '02-dashboard', route: '/' },
      { name: '03-batches', route: '/batches' },
      { name: '04-batch-new', route: '/batches/new' },
      { name: '05-batch-print', route: `/batches/${discovered.batchId}/print` },
      { name: '06-batch-scan', route: `/batches/${discovered.batchId}/scan` },
      { name: '07-checklists', route: '/checklists' },
      { name: '08-products', route: '/products' },
      { name: '09-manufacturers', route: '/manufacturers' },
      { name: '10-catalog', route: '/catalog' },
      { name: '11-audit', route: '/audit' },
      { name: '12-users', route: '/users' },
      { name: '13-public-verify', route: `/verify/${discovered.sscc}` },
      { name: '14-not-found-404', route: '/this-route-does-not-exist' },
    ];

    // Capture all 13 authenticated/public screens in light mode across mobile, tablet, desktop
    for (const bp of BREAKPOINTS) {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      for (const s of screens) {
        const consoleErrors: string[] = [];
        const onConsole = (msg: { type: () => string; text: () => string }) => {
          if (msg.type() === 'error') consoleErrors.push(msg.text());
        };
        page.on('console', onConsole);

        await page.goto(`${origin}${s.route}`, { waitUntil: 'networkidle' });
        await page.waitForTimeout(450);

        const dims = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));

        const relFile = `${bp.name}/${s.name}.png`;
        await page.screenshot({ path: path.join(OUT_ROOT, relFile), fullPage: true });
        manifest.push({
          screen: s.name,
          route: s.route,
          theme: 'light',
          breakpoint: bp.name,
          width: bp.width,
          height: bp.height,
          scrollWidth: dims.scrollWidth,
          innerWidth: dims.innerWidth,
          hasHorizontalOverflow: dims.scrollWidth > dims.innerWidth + 1,
          consoleErrors,
          file: relFile,
        });

        page.off('console', onConsole);
      }
    }

    // 3. Capture Dark Mode samples (Dashboard, Batches, 404) across mobile & desktop
    await page.evaluate(() => {
      localStorage.setItem('theme', 'dark');
      document.documentElement.classList.add('dark');
    });
    const darkScreens = [
      { name: '15-dashboard-dark', route: '/' },
      { name: '16-batches-dark', route: '/batches' },
      { name: '17-not-found-dark', route: '/this-route-does-not-exist' },
    ];
    for (const bp of [BREAKPOINTS[0], BREAKPOINTS[2]]) {
      await page.setViewportSize({ width: bp.width, height: bp.height });
      for (const s of darkScreens) {
        await page.goto(`${origin}${s.route}`, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.documentElement.classList.add('dark'));
        await page.waitForTimeout(350);

        const dims = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        const relFile = `${bp.name}/${s.name}.png`;
        await page.screenshot({ path: path.join(OUT_ROOT, relFile), fullPage: true });
        manifest.push({
          screen: s.name,
          route: s.route,
          theme: 'dark',
          breakpoint: bp.name,
          width: bp.width,
          height: bp.height,
          scrollWidth: dims.scrollWidth,
          innerWidth: dims.innerWidth,
          hasHorizontalOverflow: dims.scrollWidth > dims.innerWidth + 1,
          consoleErrors: [],
          file: relFile,
        });
      }
    }

    await authCtx.close();

    fs.writeFileSync(
      path.join(OUT_ROOT, 'manifest.json'),
      JSON.stringify(
        {
          capturedAt: new Date().toISOString(),
          totalScreenshots: manifest.length,
          overflowCount: manifest.filter((m) => m.hasHorizontalOverflow).length,
          entries: manifest,
        },
        null,
        2,
      ),
      'utf-8',
    );
  });
});
