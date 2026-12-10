import { expect, test, type Page } from '@playwright/test';

const VIEWPORTS = [
  { name: 'iPhone-15-Plus-Portrait', width: 382, height: 580 },
  { name: 'iPhone-15-Plus-Landscape', width: 594, height: 368 },
  { name: 'iPhone-16-Pro-Portrait', width: 385, height: 571 },
  { name: 'iPad-Split-Narrow', width: 669, height: 867 },
  { name: 'Tablet-Landscape', width: 951, height: 585 },
  { name: 'Desktop-1440', width: 1440, height: 900 },
] as const;

const MOCK_ADMIN = {
  id: 1,
  username: 'admin@sarvbiolabs.com',
  email: 'admin@sarvbiolabs.com',
  displayName: 'Sarv QA Admin',
  groupCode: 'ADMIN',
  groupName: 'Administrator',
  departmentName: 'Quality Assurance',
  canApproveProduct: true,
  canApproveBatch: true,
  canPrintLabel: true,
  canPrintPacking: true,
  canReprint: true,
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
    productId: 1,
    productCode: 'COL-01',
    productName: 'Colchicine IP',
    manufacturerId: 1,
    manufacturerName: 'M/s Sarv Biolabs Private Limited',
    status: 3,
    statusLabel: 'Approved',
    mfgDate: '2026-11-01',
    expDate: '2028-10-31',
    containerCount: 3,
    totalNetWeight: 75.0,
    uomCode: 'KGS',
  },
  {
    id: 102,
    batchNo: 'SB26-QA-002',
    productId: 1,
    productCode: 'COL-01',
    productName: 'Colchicine IP',
    manufacturerId: 1,
    manufacturerName: 'M/s Sarv Biolabs Private Limited',
    status: 2,
    statusLabel: 'For QA',
    mfgDate: '2026-12-01',
    expDate: '2028-11-30',
    containerCount: 4,
    totalNetWeight: 100.0,
    uomCode: 'KGS',
  },
];

const MOCK_BATCH_DETAIL = {
  ...MOCK_BATCHES[0],
  approvedByName: 'Dr. Meera Sharma',
  approvedOn: '2026-12-10T08:30:00Z',
  containers: [
    {
      id: 501,
      containerNo: 1,
      sscc: '089012345600000018',
      grossWeight: 26.5,
      tareWeight: 1.5,
      netWeight: 25.0,
      uomCode: 'KGS',
      isScrapped: false,
    },
  ],
  checklistResponses: [],
  signatures: [
    {
      id: 901,
      signerName: 'Dr. Meera Sharma',
      signerEmail: 'qa@sarvbiolabs.com',
      meaning: 'QA_APPROVAL',
      signedAt: '2026-12-10T08:30:00Z',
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
    requestId: 'req-phase4-5001',
    hasSignature: true,
  },
  {
    id: 5000,
    occurredAt: '2026-12-10T08:10:00Z',
    actorEmail: 'production@sarvbiolabs.com',
    actorName: 'Rohan Verma',
    actorRole: 'EMPLOYEE',
    entityType: 'BATCH',
    entityId: '102',
    action: 'BATCH_SUBMITTED_QA',
    summary: 'Submitted batch SB26-QA-002 for QA review',
    ipAddress: '10.20.30.41',
    requestId: 'req-phase4-5000',
    hasSignature: false,
  },
];

const MOCK_AUDIT_DETAIL = {
  ...MOCK_AUDIT_EVENTS[0],
  userAgent: 'Playwright/1.50',
  beforeState: { status: 2, approvedBy: null },
  afterState: { status: 3, approvedBy: 'Dr. Meera Sharma' },
  diffs: [
    { field: 'status', changeType: 'MODIFIED', beforeValue: 2, afterValue: 3 },
    { field: 'approvedBy', changeType: 'ADDED', beforeValue: null, afterValue: 'Dr. Meera Sharma' },
  ],
  linkedSignatures: [
    {
      id: 901,
      actorName: 'Dr. Meera Sharma',
      actorEmail: 'qa@sarvbiolabs.com',
      actionType: 'QA_APPROVE',
      meaning: 'QA_APPROVAL',
      signedAt: '2026-12-10T08:30:00Z',
      reason: 'All GMP checks passed.',
      recordSha256: 'abc123def456',
    },
  ],
};

async function mockPhase4Apis(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = route.request().url();

    if (url.includes('/api/v1/auth/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_ADMIN),
      });
    }
    if (url.includes('/api/v1/dashboard/summary')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_SUMMARY),
      });
    }
    if (url.includes('/api/v1/search')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          query: 'SB26',
          totalHits: 2,
          batches: [
            {
              type: 'BATCH',
              id: 101,
              title: 'SB26-APR-001',
              subtitle: 'Colchicine IP • Approved',
              code: 'SB26-APR-001',
              status: 3,
              statusLabel: 'Approved',
              batchId: 101,
              route: '/batches?q=SB26-APR-001',
            },
          ],
          containers: [
            {
              type: 'CONTAINER',
              id: 501,
              title: '089012345600000018',
              subtitle: 'Batch SB26-APR-001 • Drum #1',
              code: '089012345600000018',
              status: 3,
              statusLabel: 'Approved',
              batchId: 101,
              route: '/batches?q=SB26-APR-001',
            },
          ],
          products: [],
          manufacturers: [],
        }),
      });
    }
    if (url.includes('/api/v1/audit/filters')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          entityTypes: ['BATCH', 'PRODUCT', 'PRINT_EVENT'],
          actions: ['BATCH_APPROVED', 'BATCH_SUBMITTED_QA', 'PRINT_EXECUTED'],
          actors: [
            { email: 'qa@sarvbiolabs.com', name: 'Dr. Meera Sharma' },
            { email: 'production@sarvbiolabs.com', name: 'Rohan Verma' },
          ],
        }),
      });
    }
    if (/\/api\/v1\/audit\/events\/\d+/.test(url)) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_AUDIT_DETAIL),
      });
    }
    if (url.includes('/api/v1/audit/events')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: MOCK_AUDIT_EVENTS,
          nextCursorId: null,
          hasMore: false,
          totalCount: MOCK_AUDIT_EVENTS.length,
          queryTimeMs: 4,
        }),
      });
    }
    if (url.includes('/api/v1/audit/export.csv')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/csv; charset=utf-8',
        body: 'id,occurred_at,actor_email,entity_type,action\n5001,2026-12-10T08:30:00Z,qa@sarvbiolabs.com,BATCH,BATCH_APPROVED\n',
      });
    }
    if (/\/api\/v1\/batches\/\d+$/.test(url)) {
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
    if (url.includes('/api/v1/products')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 1,
            code: 'COL-01',
            name: 'Colchicine IP',
            upic: '1234567890123456789',
            approvedOn: '2026-12-01T00:00:00Z',
          },
        ]),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    });
  });
}

async function assertZeroHorizontalOverflow(page: Page) {
  const result = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    result.scrollWidth,
    `Horizontal overflow: scrollWidth=${result.scrollWidth} > clientWidth=${result.clientWidth}`,
  ).toBeLessThanOrEqual(result.clientWidth);
}

test.describe('Phase 4: Audit Trail, Command Palette, Bento Dashboard & Print Center UX', () => {
  for (const vp of VIEWPORTS) {
    test(`[${vp.name} ${vp.width}x${vp.height}] Bento Dashboard, Ctrl+K, /audit & /batches Print shortcuts`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await mockPhase4Apis(page);

      // 1. Dashboard Bento Intelligence
      await page.goto('/');
      await expect(page.getByText('Phase 4 Active')).toBeVisible();
      await expect(page.getByTestId('bento-compliance-section')).toBeVisible();
      await expect(page.getByTestId('pending-qa-queue-card')).toBeVisible();
      await expect(page.getByTestId('recent-signatures-card')).toBeVisible();
      await assertZeroHorizontalOverflow(page);

      // 2. Global Command Palette via Ctrl+K
      await page.keyboard.press('Control+k');
      const cmdInput = page.locator('[cmdk-input]');
      await expect(cmdInput).toBeVisible();
      await cmdInput.fill('SB26');
      await expect(page.getByText('SB26-APR-001').locator('visible=true').first()).toBeVisible({
        timeout: 5000,
      });
      await page.keyboard.press('Escape');
      await expect(cmdInput).toBeHidden();

      // 3. Immutable Audit Trail Explorer & Diff Drawer
      await page.goto('/audit');
      await expect(page.getByRole('heading', { name: /immutable audit trail/i })).toBeVisible();
      await expect(page.getByText('BATCH_APPROVED').locator('visible=true').first()).toBeVisible();
      await assertZeroHorizontalOverflow(page);

      await page.getByText('BATCH_APPROVED').locator('visible=true').first().click();
      await expect(page.getByText(/field-level jsonb diff/i)).toBeVisible();
      await expect(page.getByText('MODIFIED').locator('visible=true').first()).toBeVisible();
      await page.keyboard.press('Escape');

      // 4. Batches Print Center & QR Scanner visibility (table/card + QA panel)
      await page.goto('/batches');
      await expect(page.getByText('SB26-APR-001').locator('visible=true').first()).toBeVisible();
      await assertZeroHorizontalOverflow(page);

      const printShortcut = page.locator('a[href*="/batches/101/print"]').locator('visible=true').first();
      const scanShortcut = page.locator('a[href*="/batches/101/scan"]').locator('visible=true').first();
      await expect(printShortcut).toBeVisible();
      await expect(scanShortcut).toBeVisible();

      // Open QA Panel for Approved batch and verify top Print Center & QR Scanner strip is immediately visible
      const inspectBtn = page
        .getByRole('button', { name: /inspect|qa review/i })
        .locator('visible=true')
        .first();
      await inspectBtn.click();

      const qaPrintStrip = page.getByTestId('qa-panel-print-strip');
      await expect(qaPrintStrip).toBeVisible();
      await expect(qaPrintStrip.getByRole('link', { name: /print center/i })).toBeVisible();
      await expect(qaPrintStrip.getByRole('link', { name: /qr scanner/i })).toBeVisible();
      await assertZeroHorizontalOverflow(page);
    });
  }
});
