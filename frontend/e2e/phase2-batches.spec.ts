import { expect, test, type Page } from '@playwright/test';

const MOCK_USER = {
  id: 1,
  email: 'qa.lead@sarvbiolabs.com',
  displayName: 'Dr. Ananya Sharma',
  groupId: 1,
  groupCode: 'ADMIN',
  groupName: 'Administrator',
  departmentId: 2,
  departmentName: 'Quality Assurance',
  canApproveProduct: true,
  canApproveCustomer: true,
  canAddChecklist: true,
  canPrintPacking: true,
  canPrintLabel: true,
  canApproveCoa: true,
  isActive: true,
  expireOn: null,
};

const MOCK_PRODUCTS = [
  {
    id: 10,
    code: 'SB-API-001',
    name: 'Paclitaxel USP',
    typeId: 1,
    typeName: 'API',
    categoryId: 1,
    categoryName: 'Oncology',
    uomId: 1,
    uomCode: 'KG',
    manufacturerId: 1,
    manufacturerName: 'Sarv Biolabs',
    upic: 'AAICS6960Q018KYG0YK',
    casNo: '33069-62-4',
    ndcNo: null,
    drugLicNo: 'S-MNB/08/07',
    market: 'EU',
    revisionNo: '01',
    storage: '2-8°C',
    remarks: null,
    approvedByName: 'Dr. Ananya Sharma',
    approvedOn: '2026-10-01T10:00:00Z',
  },
];

const MOCK_UOMS = [
  { id: 1, code: 'KG', description: 'Kilogram', remarks: null, isActive: true },
  { id: 2, code: 'GM', description: 'Gram', remarks: null, isActive: true },
];

const MOCK_BATCHES = [
  {
    id: 101,
    batchNo: 'SB26-001',
    isLot: false,
    productId: 10,
    productCode: 'SB-API-001',
    productName: 'Paclitaxel USP',
    mfgDate: '2026-11-15',
    expiryDate: '2028-11-14',
    retestDate: null,
    batchSize: 50.0,
    uomPrecision: 3,
    status: 2,
    containerCount: 2,
    saleorderNo: 'SO-2026-101',
    customerName: 'Nordic Pharma GmbH',
    createdAt: '2026-11-15T08:00:00Z',
    updatedAt: '2026-11-16T09:30:00Z',
  },
];

const MOCK_BATCH_DETAIL = {
  ...MOCK_BATCHES[0],
  balanceNo: 'BAL-QA-04',
  leastCount: 0.001,
  controlledRoom: true,
  storageCondition: '2-8°C protected from light',
  totalDispatchQty: 50.0,
  specimenCopy: false,
  labelCopy: 2,
  outerLabel: true,
  remarks: 'Standard GMP batch',
  prodApprovedByName: 'R. Verma',
  prodApprovedAt: '2026-11-16T09:00:00Z',
  qaApprovedByName: null,
  qaApprovedAt: null,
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
      uomCode: 'KG',
      containerNo: '001',
      containerSize: '25L',
      containerArNo: 'AR-26-01',
      tareWeight: 1.25,
      grossWeight: 26.25,
      netWeight: 25.0,
      grossWeightQa: 26.251,
      gwqDeviation: 0.001,
      gwqWithinTolerance: true,
      innerBag: 'LDPE',
      middleBag: 'Black LDPE',
      outerBag: 'HDPE Drum',
      sscc: 'AAICS6960Q018KYG001',
      isApproved: true,
      isScrapped: false,
      scrapReason: null,
    },
    {
      id: 502,
      batchId: 101,
      containerType: 2,
      sealNo: 'SEAL-002',
      uomId: 1,
      uomCode: 'KG',
      containerNo: '002',
      containerSize: '25L',
      containerArNo: 'AR-26-02',
      tareWeight: 1.25,
      grossWeight: 26.25,
      netWeight: 25.0,
      grossWeightQa: null,
      gwqDeviation: null,
      gwqWithinTolerance: null,
      innerBag: 'LDPE',
      middleBag: 'Black LDPE',
      outerBag: 'HDPE Drum',
      sscc: 'AAICS6960Q018KYG002',
      isApproved: false,
      isScrapped: false,
      scrapReason: null,
    },
  ],
  checklistResponses: [
    {
      checklistId: 1,
      name: 'Container seal integrity verified',
      description: 'Verify tamper-evident seal matches batch log.',
      inputType: 'YES_NO_NA',
      options: null,
      value: 'YES',
      remarks: 'All seals intact',
    },
  ],
  signatures: [
    {
      id: 901,
      actorName: 'R. Verma',
      actorEmail: 'r.verma@sarvbiolabs.com',
      actionType: 'PROD_APPROVAL',
      meaning: 'Production weights complete and submitted for QA review.',
      reason: 'Ready for QA inspection',
      recordSha256: 'a3f1c8e2d90b7f4c1a5e6b8d2c4f0a1b9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b',
      signedAt: '2026-11-16T09:00:00Z',
    },
  ],
};

const MOCK_CHECKLISTS = [
  {
    id: 1,
    name: 'Container seal integrity verified',
    description: 'Verify tamper-evident seal matches batch log.',
    inputType: 'YES_NO_NA',
    options: null,
    remarks: 'SOP-QA-014',
    isActive: true,
  },
  {
    id: 2,
    name: 'Packaging condition grade',
    description: 'Assess outer drum condition prior to dispatch.',
    inputType: 'DROPDOWN',
    options: ['Grade A — Pristine', 'Grade B — Minor scuff', 'Reject'],
    remarks: null,
    isActive: true,
  },
];

async function mockPhase2Api(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;

    if (path === '/api/v1/auth/me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_USER),
      });
    }
    if (path === '/api/v1/products') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_PRODUCTS),
      });
    }
    if (path === '/api/v1/uoms') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_UOMS),
      });
    }
    if (path === '/api/v1/batches') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_BATCHES),
      });
    }
    if (path === '/api/v1/batches/101') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_BATCH_DETAIL),
      });
    }
    if (path === '/api/v1/batches/101/checklists') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_BATCH_DETAIL.checklistResponses),
      });
    }
    if (path === '/api/v1/checklists') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_CHECKLISTS),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({}),
    });
  });
}

const TARGET_VIEWPORTS = [
  { name: 'Outer Folded (382x580)', width: 382, height: 580, expectDualPane: false },
  { name: 'Inner Portrait (669x867)', width: 669, height: 867, expectDualPane: false },
  { name: 'Inner Landscape (951x585)', width: 951, height: 585, expectDualPane: true },
  { name: 'Desktop (1440x900)', width: 1440, height: 900, expectDualPane: true },
];

test.describe('Phase 2 Batches & Checklists Responsive Suite', () => {
  for (const vp of TARGET_VIEWPORTS) {
    test(`renders /batches & /checklists cleanly at ${vp.name} with zero horizontal overflow`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await mockPhase2Api(page);

      // 1. Verify /batches
      await page.goto('/batches');
      await expect(
        page.getByRole('heading', { name: /batch manufacturing & qa queue/i }),
      ).toBeVisible();
      await expect(page.getByText('SB26-001').first()).toBeVisible();

      const batchesOverflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(batchesOverflow.scrollWidth).toBeLessThanOrEqual(batchesOverflow.innerWidth);

      // Select batch to inspect QA panel
      const inspectBtn = page.getByRole('button', { name: /inspect|qa review/i }).first();
      await inspectBtn.click();

      if (vp.expectDualPane) {
        const gutter = page.getByTestId('fold-gutter');
        await expect(gutter).toBeVisible();
        const gutterBox = await gutter.boundingBox();
        expect(gutterBox).not.toBeNull();
        expect(Math.round(gutterBox!.width)).toBe(28);
      } else {
        await expect(page.getByRole('dialog')).toBeVisible();
      }

      const detailOverflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(detailOverflow.scrollWidth).toBeLessThanOrEqual(detailOverflow.innerWidth);

      // 2. Verify /checklists
      await page.goto('/checklists');
      await expect(
        page.getByRole('heading', { name: /qa checklist templates/i }),
      ).toBeVisible();
      await expect(page.getByText('Container seal integrity verified').first()).toBeVisible();

      const checklistsOverflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(checklistsOverflow.scrollWidth).toBeLessThanOrEqual(checklistsOverflow.innerWidth);
    });
  }
});
