import { expect, test, type Page } from '@playwright/test';

const MOCK_ADMIN = {
  id: 1,
  username: 'admin@sarvbiolabs.com',
  email: 'admin@sarvbiolabs.com',
  displayName: 'Sarv QA Admin',
  groupId: 1,
  groupCode: 'ADMIN',
  groupName: 'Administrator',
  departmentId: 1,
  departmentName: 'Quality Assurance',
  canApproveProduct: true,
  canApproveCustomer: true,
  canApproveBatch: true,
  canAddChecklist: true,
  canPrintLabel: true,
  canPrintPacking: true,
  canReprint: true,
  canApproveCoa: true,
  isActive: true,
  expireOn: null,
};

const MOCK_SUMMARY = {
  products: 4,
  manufacturers: 2,
  categories: 3,
  productTypes: 2,
  uoms: 3,
  users: 5,
  batches: 6,
  batchesForProduction: 1,
  batchesForQa: 1,
  batchesApproved: 2,
  batchesVerified: 1,
  batchesScrapped: 1,
  activeChecklists: 2,
  totalAuditEvents: 148,
  auditEventsLast24h: 24,
  totalPrintEvents: 19,
  reprintEvents: 3,
  verificationsLast24h: 11,
  totalMatchedVerifications: 42,
  totalFailedVerifications: 1,
  totalElectronicSignatures: 12,
  pendingQaQueue: [
    {
      id: 102,
      batchNo: 'SB26-QA-002',
      productCode: 'COL-01',
      productName: 'Colchicine IP',
      containerCount: 4,
      submittedAt: '2026-12-10T08:15:00Z',
      mfgDate: '2026-12-01',
    },
  ],
  recentSignatures: [
    {
      id: 901,
      entityType: 'BATCH',
      entityId: '101',
      actionType: 'QA_APPROVE',
      actorName: 'Dr. Meera Sharma',
      actorEmail: 'qa@sarvbiolabs.com',
      meaning: 'QA_APPROVAL',
      signedAt: '2026-12-10T08:30:00Z',
    },
  ],
};

const MOCK_BATCHES = [
  {
    id: 101,
    batchNo: 'SB26-APR-001',
    isLot: false,
    productId: 1,
    productCode: 'COL-01',
    productName: 'Colchicine IP',
    manufacturerId: 1,
    manufacturerName: 'M/s Sarv Biolabs Private Limited',
    mfgDate: '2026-11-01',
    expiryDate: '2028-10-31',
    retestDate: null,
    batchSize: 75,
    uomPrecision: 3,
    status: 3,
    statusLabel: 'Approved',
    containerCount: 3,
    totalNetWeight: 75.0,
    uomCode: 'KGS',
    saleorderNo: 'SO-2026-101',
    customerName: 'Nordic Pharma GmbH',
    createdAt: '2026-11-01T08:00:00Z',
    updatedAt: '2026-11-02T09:30:00Z',
  },
  {
    id: 102,
    batchNo: 'SB26-QA-002',
    isLot: false,
    productId: 1,
    productCode: 'COL-01',
    productName: 'Colchicine IP',
    manufacturerId: 1,
    manufacturerName: 'M/s Sarv Biolabs Private Limited',
    mfgDate: '2026-12-01',
    expiryDate: '2028-11-30',
    retestDate: null,
    batchSize: 100,
    uomPrecision: 3,
    status: 2,
    statusLabel: 'For QA',
    containerCount: 4,
    totalNetWeight: 100.0,
    uomCode: 'KGS',
    saleorderNo: 'SO-2026-102',
    customerName: 'Alpine Generics AG',
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-02T10:15:00Z',
  },
];

const MOCK_BATCH_DETAIL = {
  ...MOCK_BATCHES[0],
  balanceNo: 'BAL-QA-04',
  leastCount: 0.001,
  controlledRoom: true,
  storageCondition: '2-8°C',
  totalDispatchQty: 75,
  specimenCopy: false,
  labelCopy: 1,
  outerLabel: true,
  remarks: null,
  prodApprovedByName: 'Rohan Verma',
  prodApprovedAt: '2026-11-02T08:00:00Z',
  qaApprovedByName: 'Dr. Meera Sharma',
  qaApprovedAt: '2026-11-02T09:00:00Z',
  verifiedByName: null,
  verifiedAt: null,
  scrappedByName: null,
  scrappedAt: null,
  scrapReason: null,
  containers: [
    {
      id: 501,
      batchId: 101,
      containerType: 2,
      sealNo: 'SEAL-001',
      uomId: 1,
      uomCode: 'KGS',
      containerNo: 'DRUM-01',
      containerSize: '25 KG',
      containerArNo: 'AR-01',
      tareWeight: 2.5,
      grossWeight: 27.5,
      netWeight: 25.0,
      grossWeightQa: 27.5,
      gwqDeviation: 0,
      gwqWithinTolerance: true,
      innerBag: null,
      middleBag: null,
      outerBag: null,
      sscc: 'AAICS6960Q01N7L2P7I',
      isApproved: true,
      isScrapped: false,
      scrapReason: null,
    },
  ],
  checklistResponses: [],
  signatures: [
    {
      id: 901,
      actorName: 'Dr. Meera Sharma',
      actorEmail: 'qa@sarvbiolabs.com',
      signerName: 'Dr. Meera Sharma',
      signerEmail: 'qa@sarvbiolabs.com',
      actionType: 'QA_APPROVE',
      meaning: 'QA_APPROVAL',
      signedAt: '2026-11-02T09:00:00Z',
      reason: 'All GWQ tolerances and GMP checklist items verified.',
    },
  ],
};

const MOCK_AUDIT_EVENTS = [
  {
    id: 5001,
    occurredAt: '2026-12-10T08:30:00Z',
    actorEmail: 'qa@sarvbiolabs.com',
    actorName: 'Dr. Meera Sharma',
    actorRole: 'MANAGER',
    entityType: 'BATCH',
    entityId: '101',
    action: 'BATCH_APPROVED',
    summary: 'Approved batch SB26-APR-001 under 21 CFR Part 11',
    ipAddress: '10.20.30.40',
    requestId: 'req-phase5-5001',
    hasSignature: true,
  },
];

async function mockAuthenticatedApis(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = route.request().url();

    if (url.includes('/api/v1/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_ADMIN),
      });
    }
    if (url.includes('/api/v1/auth/csrf')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'mock-csrf-token' }),
      });
    }
    if (url.includes('/api/v1/dashboard/summary')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_SUMMARY),
      });
    }
    if (/\/api\/v1\/batches\/\d+\/print-events/.test(url)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
    if (/\/api\/v1\/batches\/\d+\/verifications/.test(url)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
    if (/\/api\/v1\/batches\/\d+$/.test(url.split('?')[0] ?? '')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_BATCH_DETAIL),
      });
    }
    if (url.includes('/api/v1/batches')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_BATCHES),
      });
    }
    if (url.includes('/api/v1/checklists')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            name: 'GMP Drum Inspection',
            description: 'Standard API container inspection checklist',
            isActive: true,
            items: [
              {
                id: 11,
                question: 'Seal intact and tamper-evident?',
                responseType: 'YES_NO_NA',
                mandatory: true,
                options: [],
              },
            ],
          },
        ]),
      });
    }
    if (url.includes('/api/v1/products')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            code: 'COL-01',
            name: 'Colchicine IP',
            genericName: 'Colchicine',
            brandName: 'SarvCol',
            upic: 'AAICS6960Q01QX93N95',
            manufacturerId: 1,
            manufacturerName: 'M/s Sarv Biolabs Private Limited',
            categoryId: 1,
            categoryName: 'Alkaloids',
            productTypeId: 1,
            productTypeName: 'API',
            uomId: 1,
            uomCode: 'KGS',
            storageCondition: '2-8°C',
            shelfLifeMonths: 24,
            approvedOn: '2026-11-01T00:00:00Z',
            isActive: true,
          },
        ]),
      });
    }
    if (url.includes('/api/v1/manufacturers')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            code: 'SARV-01',
            name: 'M/s Sarv Biolabs Private Limited',
            address: 'Kala Amb, Himachal Pradesh, India',
            drugLicenseNo: 'S-MNB/08/07',
            gstin: '02AAICS6960Q1Z5',
            gs1CompanyPrefix: '8901234',
            printFormatNo: 'F/QA/058/02-02',
            isActive: true,
          },
        ]),
      });
    }
    if (url.includes('/api/v1/categories')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 1, code: 'ALK', name: 'Alkaloids', isActive: true }]),
      });
    }
    if (url.includes('/api/v1/product-types')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 1, code: 'API', name: 'API', isActive: true }]),
      });
    }
    if (url.includes('/api/v1/uoms')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 1, code: 'KGS', name: 'Kilograms', precision: 3, isActive: true }]),
      });
    }
    if (url.includes('/api/v1/container-types')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 2, name: 'HDPE Drum' }]),
      });
    }
    if (url.includes('/api/v1/users')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([MOCK_ADMIN]),
      });
    }
    if (url.includes('/api/v1/groups')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, code: 'ADMIN', name: 'Administrator' },
          { id: 2, code: 'MANAGER', name: 'QA Manager' },
          { id: 3, code: 'EMPLOYEE', name: 'Production' },
          { id: 4, code: 'VIEW_ONLY', name: 'Dispatch' },
        ]),
      });
    }
    if (url.includes('/api/v1/departments')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 1, name: 'Quality Assurance' }]),
      });
    }
    if (url.includes('/api/v1/audit/filters')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          entityTypes: ['BATCH', 'PRODUCT'],
          actions: ['BATCH_APPROVED', 'BATCH_SUBMITTED_QA'],
          actors: [{ email: 'qa@sarvbiolabs.com', name: 'Dr. Meera Sharma' }],
        }),
      });
    }
    if (url.includes('/api/v1/audit/events')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: MOCK_AUDIT_EVENTS,
          totalCount: MOCK_AUDIT_EVENTS.length,
          nextCursor: null,
          hasMore: false,
        }),
      });
    }
    if (url.includes('/api/v1/public/verify/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          valid: true,
          status: 'AUTHENTIC',
          sscc: 'AAICS6960Q01N7L2P7I',
          upic: 'AAICS6960Q01QX93N95',
          batchNo: 'SB26-APR-001',
          productName: 'Colchicine IP',
          productCode: 'COL-01',
          manufacturerName: 'M/s Sarv Biolabs Private Limited',
          drugLicenseNo: 'S-MNB/08/07',
          mfgDate: '2026-11-01',
          expiryDate: '2028-10-31',
          retestDate: null,
          containerNo: 'DRUM-01',
          containerTypeLabel: 'HDPE Drum',
          grossWeight: 27.5,
          netWeight: 25.0,
          uomCode: 'KGS',
          storageCondition: '2-8°C',
          batchStatusLabel: 'APPROVED',
          keyId: 'sarv-dev-ed25519-v1',
          verifiedAt: '2026-12-10T10:00:00Z',
        }),
      });
    }

    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
}

test.describe('Phase 5 Production QA Suite (6-Viewport iPhone Duo + Desktop)', () => {
  test('1. /login renders cleanly with zero horizontal overflow and zero uncaught page errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.route('**/api/v1/auth/me', (route) =>
      route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({ title: 'Unauthorized', detail: 'Authentication required' }),
      }),
    );
    await page.route('**/api/v1/auth/csrf', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: 'mock-csrf-token' }),
      }),
    );

    await page.goto('/login');
    await expect(page.getByRole('button', { name: /sign in/i }).locator('visible=true').first()).toBeVisible();

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(noOverflow).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  test('2. Authenticated navigation sweep across all 9 routes has zero horizontal overflow', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await mockAuthenticatedApis(page);

    const routes = [
      '/',
      '/batches',
      '/batches/new',
      '/checklists',
      '/products',
      '/manufacturers',
      '/catalog',
      '/audit',
      '/users',
    ] as const;

    for (const routePath of routes) {
      await page.goto(routePath);
      await expect(page.locator('h1').locator('visible=true').first()).toBeVisible({
        timeout: 10000,
      });

      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        metrics.scrollWidth,
        `Horizontal overflow on ${routePath}: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
      ).toBeLessThanOrEqual(metrics.innerWidth);
    }

    expect(pageErrors).toEqual([]);
  });

  test('3. Public /verify renders authenticity certificate outside AppShell with zero horizontal overflow', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await mockAuthenticatedApis(page);

    await page.goto('/verify/AAICS6960Q01N7L2P7I?s=valid-demo-sig');
    await expect(
      page.getByText(/authentic pharmaceutical container verified/i).locator('visible=true').first(),
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('AAICS6960Q01N7L2P7I').locator('visible=true').first()).toBeVisible();

    // Verify rendered outside AppShell (no sidebar navigation menu)
    await expect(page.getByRole('button', { name: 'Open navigation menu' })).toHaveCount(0);
    await expect(page.locator('nav[aria-label="Primary navigation"]')).toHaveCount(0);

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(noOverflow).toBe(true);
    expect(pageErrors).toEqual([]);
  });

  test('4. Touch-target accessibility check on touch viewports', async ({ page, hasTouch }) => {
    test.skip(!hasTouch, 'Touch-target assertions run only on touch viewports (hasTouch: true)');

    await mockAuthenticatedApis(page);
    await page.goto('/');

    // Primary CTA button on Dashboard ("New Batch") must meet >= 40px touch height
    const primaryCta = page.getByRole('link', { name: /new batch/i }).locator('visible=true').first();
    await expect(primaryCta).toBeVisible();
    const ctaBox = await primaryCta.boundingBox();
    expect(ctaBox, 'Primary CTA bounding box should exist').not.toBeNull();
    expect(ctaBox!.height).toBeGreaterThanOrEqual(40);

    // Secondary visible CTA button ("Batch Queue") must meet >= 36px touch height
    const secondaryCta = page
      .getByRole('link', { name: /batch queue/i })
      .locator('visible=true')
      .first();
    await expect(secondaryCta).toBeVisible();
    const secondaryBox = await secondaryCta.boundingBox();
    expect(secondaryBox).not.toBeNull();
    expect(secondaryBox!.height).toBeGreaterThanOrEqual(36);

    // Mobile nav trigger (< 640px) must meet >= 40px accessible touch target
    const viewport = page.viewportSize();
    if (viewport && viewport.width < 640) {
      const mobileNavTrigger = page
        .getByRole('button', { name: 'Open navigation menu' })
        .locator('visible=true')
        .first();
      await expect(mobileNavTrigger).toBeVisible();
      const navBox = await mobileNavTrigger.boundingBox();
      expect(navBox, 'Mobile nav trigger bounding box should exist').not.toBeNull();
      expect(navBox!.height).toBeGreaterThanOrEqual(40);
      expect(navBox!.width).toBeGreaterThanOrEqual(40);
    }
  });

  test('5. Dual-pane check on 951x585 (iphone-duo-inner-landscape) inspects batch cleanly with zero overflow', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'iphone-duo-inner-landscape',
      'Dual-pane landscape inspection runs on iphone-duo-inner-landscape (951x585)',
    );

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await mockAuthenticatedApis(page);
    await page.goto('/batches');

    await expect(page.getByText('SB26-APR-001').locator('visible=true').first()).toBeVisible({
      timeout: 10000,
    });

    // Use visible=true because desktop table (hidden sm:block) precedes mobile cards (sm:hidden)
    const inspectBtn = page
      .getByRole('button', { name: /inspect|qa review/i })
      .locator('visible=true')
      .first();
    await expect(inspectBtn).toBeVisible();
    await inspectBtn.click();

    await expect(page.getByText('DRUM-01').locator('visible=true').first()).toBeVisible({
      timeout: 10000,
    });

    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    expect(pageErrors).toEqual([]);
  });
});
