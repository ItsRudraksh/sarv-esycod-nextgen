import { expect, test, type Page } from '@playwright/test';

async function mockPhase3Api(page: Page) {
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 1,
        email: 'qa@sarvbiolabs.com',
        displayName: 'QA Lead',
        groupId: 1,
        groupCode: 'ADMIN',
        groupName: 'Admin',
        departmentId: 1,
        departmentName: 'Quality',
        canApproveProduct: true,
        canApproveCustomer: true,
        canAddChecklist: true,
        canPrintPacking: true,
        canPrintLabel: true,
        canApproveCoa: true,
        isActive: true,
        expireOn: null,
      }),
    }),
  );

  await page.route('**/api/v1/batches/101', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 101,
        batchNo: 'SB26-001',
        isLot: false,
        productId: 10,
        productCode: 'SB-API-001',
        productName: 'Paclitaxel USP',
        mfgDate: '2026-11-15',
        expiryDate: '2028-11-14',
        retestDate: null,
        batchSize: 50,
        uomPrecision: 3,
        status: 3,
        containerCount: 1,
        saleorderNo: 'SO-2026-101',
        customerName: 'Nordic Pharma GmbH',
        createdAt: '2026-11-15T08:00:00Z',
        updatedAt: '2026-11-16T09:30:00Z',
        balanceNo: 'BAL-QA-04',
        leastCount: 0.001,
        controlledRoom: true,
        storageCondition: '2-8°C',
        totalDispatchQty: 50,
        specimenCopy: false,
        labelCopy: 1,
        outerLabel: true,
        remarks: null,
        prodApprovedByName: 'Prod Lead',
        prodApprovedAt: '2026-11-16T08:00:00Z',
        qaApprovedByName: 'QA Lead',
        qaApprovedAt: '2026-11-16T09:00:00Z',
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
            sscc: 'AAICS6960Q018KYG0YK',
            isApproved: true,
            isScrapped: false,
            scrapReason: null,
          },
        ],
        checklistResponses: [],
        signatures: [],
      }),
    }),
  );

  await page.route('**/api/v1/batches/101/print-events', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );

  await page.route('**/api/v1/batches/101/qr-payloads', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          containerId: 501,
          containerNo: 'DRUM-01',
          sscc: 'AAICS6960Q018KYG0YK',
          qrPayload: 'AAICS6960Q01QX93N95|Paclitaxel USP|SarvOnco|M/s Sarv Biolabs|Kala Amb|SB26-001|50.000 KGS|2026-11-15|2028-11-14|AAICS6960Q018KYG0YK|S-MNB/08/07|2-8C|27.500 KGS|25.000 KGS|VER=2|SIG=mockSig123',
          qrSignatureB64url: 'mockSig123',
          qrKeyId: 'sarv-dev-ed25519-v1',
          verifyPath: '/verify/AAICS6960Q018KYG0YK?s=mockSig123',
        },
      ]),
    }),
  );

  await page.route('**/api/v1/batches/101/verifications', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );

  await page.route('**/api/v1/public/verify/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        valid: true,
        status: 'AUTHENTIC',
        sscc: 'AAICS6960Q018KYG0YK',
        upic: 'AAICS6960Q01QX93N95',
        batchNo: 'SB26-001',
        productName: 'Paclitaxel USP',
        productCode: 'SB-API-001',
        manufacturerName: 'M/s Sarv Biolabs Private Limited',
        drugLicenseNo: 'S-MNB/08/07',
        mfgDate: '2026-11-15',
        expiryDate: '2028-11-14',
        retestDate: null,
        containerNo: 'DRUM-01',
        containerTypeLabel: 'HDPE',
        grossWeight: 27.5,
        netWeight: 25.0,
        uomCode: 'KGS',
        storageCondition: '2-8°C',
        batchStatusLabel: 'APPROVED',
        keyId: 'sarv-dev-ed25519-v1',
        verifiedAt: '2026-12-10T10:00:00Z',
      }),
    }),
  );
}

test.describe('Phase 3 Print Center, Scanner & Public Certificate Suite', () => {
  test('renders Print Center, Scanner, and Public Verify with zero horizontal overflow', async ({ page }) => {
    await mockPhase3Api(page);

    // 1. Print Center
    await page.goto('/batches/101/print');
    await expect(page.getByRole('heading', { name: /controlled print center/i })).toBeVisible();
    await expect(page.getByText('Format No: F/QA/058/02-02').first()).toBeVisible();
    const printOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(printOverflow).toBe(true);

    // 2. Scanner
    await page.goto('/batches/101/scan');
    await expect(page.getByRole('heading', { name: /qr verification scanner/i })).toBeVisible();
    const scanOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(scanOverflow).toBe(true);

    // 3. Public Authenticity Certificate (no login required)
    await page.goto('/verify/AAICS6960Q018KYG0YK?s=mockSig123');
    await expect(page.getByText(/authentic pharmaceutical container verified/i)).toBeVisible();
    await expect(page.getByText('AAICS6960Q018KYG0YK').first()).toBeVisible();
    const pubOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(pubOverflow).toBe(true);
  });
});
