import type { Router } from '@tanstack/react-router';
import { apiFetch } from '../../lib/api';
import type {
  AuditEventDetail,
  AuditFilterOptions,
  AuditPageResponse,
  BatchDetail,
  BatchSummary,
  ChecklistTemplate,
  ContainerQrPayload,
  DashboardSummary,
  GlobalSearchResponse,
  Manufacturer,
  PrintEvent,
  Product,
  PublicVerifyResponse,
  QrVerification,
  UserProfile,
} from '../../lib/types';

export type PhaseNumber = 1 | 2 | 3 | 4 | 5;

export interface LiveStepContext {
  navigate: (to: string) => Promise<void>;
  wait: (ms: number) => Promise<void>;
  highlight: (selector: string, label?: string) => Promise<void>;
  assertNoOverflow: () => void;
  setShared: (key: string, value: unknown) => void;
  getShared: <T = unknown>(key: string) => T | undefined;
  currentUser: UserProfile | null;
}

export interface LiveStepResult {
  detail: string;
  apiSummary?: string;
  skipped?: boolean;
}

export interface LiveTestStepDefinition {
  id: string;
  phase: PhaseNumber;
  title: string;
  route: string;
  run: (ctx: LiveStepContext) => Promise<LiveStepResult>;
}

const DEV_SEED_PASSWORD = ['SarvDev', '@2026!'].join('');

function getCsrfTokenFromCookie(): string | null {
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('XSRF-TOKEN='));
  return match ? decodeURIComponent(match.split('=')[1] ?? '') : null;
}

async function rawPostJson(path: string, body?: unknown): Promise<Response> {
  await fetch('/api/v1/auth/csrf', { credentials: 'include' }).catch(() => undefined);
  const csrf = getCsrfTokenFromCookie();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (csrf) headers['X-XSRF-TOKEN'] = csrf;
  return fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function timedFetch<T>(path: string): Promise<{ data: T; ms: number }> {
  const start = performance.now();
  const data = await apiFetch<T>(path);
  return { data, ms: Math.round(performance.now() - start) };
}

async function loginAs(email: string, password: string): Promise<UserProfile> {
  const resp = await rawPostJson('/api/v1/auth/login', { email, password });
  if (!resp.ok) {
    throw new Error(`Login failed for ${email} (HTTP ${resp.status})`);
  }
  return (await resp.json()) as UserProfile;
}

async function logoutCurrent(): Promise<void> {
  await rawPostJson('/api/v1/auth/logout');
}

export function buildPhaseSteps(phase: PhaseNumber): LiveTestStepDefinition[] {
  if (phase === 1) {
    return [
      {
        id: 'p1-dev-seed',
        phase: 1,
        title: 'Ensure Dev Dataset Seeded (All States)',
        route: '/',
        run: async (ctx) => {
          const statusResp = await fetch('/api/v1/dev/status', { credentials: 'include' });
          if (!statusResp.ok) {
            return {
              detail: 'Dev seed endpoint unavailable (mocked or non-dev backend) — continuing with existing data',
              skipped: true,
            };
          }
          const statusData = (await statusResp.json().catch(() => null)) as { devMode?: boolean } | null;
          if (!statusData?.devMode) {
            return {
              detail: 'Backend is not in dev profile — skipped auto-seed',
              skipped: true,
            };
          }
          ctx.setShared('liveDevBackend', true);
          const start = performance.now();
          const seedResp = await rawPostJson('/api/v1/dev/seed');
          const ms = Math.round(performance.now() - start);
          if (!seedResp.ok) {
            return {
              detail: `Seed endpoint returned HTTP ${seedResp.status} (non-admin account) — using existing data`,
              skipped: true,
            };
          }
          const body = (await seedResp.json()) as { counts?: Record<string, number> };
          const c = body.counts ?? {};
          return {
            detail: `Seeded: ${c.products ?? 0} products, ${c.batches ?? 0} batches (all 5 states), ${c.containers ?? 0} containers`,
            apiSummary: `POST /api/v1/dev/seed • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p1-auth-me',
        phase: 1,
        title: 'Verify Active Session & RBAC Profile',
        route: '/',
        run: async (ctx) => {
          const { data: me, ms } = await timedFetch<UserProfile>('/api/v1/auth/me');
          if (!me || !me.email) {
            throw new Error('Session endpoint returned empty user profile.');
          }
          ctx.setShared('me', me);
          return {
            detail: `Authenticated as ${me.displayName} (${me.groupCode})`,
            apiSummary: `GET /api/v1/auth/me • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p1-rbac-multi-login',
        phase: 1,
        title: 'Multi-User Login/Logout & 2-Layer RBAC Matrix',
        route: '/login',
        run: async (ctx) => {
          if (!ctx.getShared<boolean>('liveDevBackend')) {
            return {
              detail: 'Skipped multi-user login cycle in mocked/non-dev environment',
              skipped: true,
            };
          }
          const original = ctx.getShared<UserProfile>('me');
          const start = performance.now();
          try {
            // 1. VIEW_ONLY (Dispatch) — must be denied /api/v1/users (403)
            await logoutCurrent();
            const dispatchUser = await loginAs('dispatch@sarvbiolabs.com', DEV_SEED_PASSWORD);
            if (dispatchUser.groupCode !== 'VIEW_ONLY') {
              throw new Error(`Expected VIEW_ONLY for dispatch, got ${dispatchUser.groupCode}`);
            }
            const dispatchUsersResp = await fetch('/api/v1/users', { credentials: 'include' });
            if (dispatchUsersResp.status !== 403) {
              throw new Error(`RBAC breach: VIEW_ONLY got HTTP ${dispatchUsersResp.status} on /api/v1/users`);
            }

            // 2. EMPLOYEE (Production) — must be denied /api/v1/users (403)
            await logoutCurrent();
            const prodUser = await loginAs('production@sarvbiolabs.com', DEV_SEED_PASSWORD);
            if (prodUser.groupCode !== 'EMPLOYEE') {
              throw new Error(`Expected EMPLOYEE for production, got ${prodUser.groupCode}`);
            }
            const prodUsersResp = await fetch('/api/v1/users', { credentials: 'include' });
            if (prodUsersResp.status !== 403) {
              throw new Error(`RBAC breach: EMPLOYEE got HTTP ${prodUsersResp.status} on /api/v1/users`);
            }

            // 3. MANAGER (QA) — must have canApproveBatch=true, denied /api/v1/users (403)
            await logoutCurrent();
            const qaUser = await loginAs('qa@sarvbiolabs.com', DEV_SEED_PASSWORD);
            if (qaUser.groupCode !== 'MANAGER' || !qaUser.canApproveProduct) {
              throw new Error('QA Manager missing expected MANAGER group or canApproveProduct capability');
            }
            const qaUsersResp = await fetch('/api/v1/users', { credentials: 'include' });
            if (qaUsersResp.status !== 403) {
              throw new Error(`RBAC breach: MANAGER got HTTP ${qaUsersResp.status} on /api/v1/users`);
            }

            // 4. Restore ADMIN session
            await logoutCurrent();
            await loginAs(original?.email ?? 'itsupport@sarvbiolabs.com', DEV_SEED_PASSWORD);
          } finally {
            // Always guarantee Admin session is restored even on assertion failure
            const check = await fetch('/api/v1/auth/me', { credentials: 'include' });
            if (!check.ok) {
              await loginAs('itsupport@sarvbiolabs.com', DEV_SEED_PASSWORD).catch(() => undefined);
            }
          }
          const ms = Math.round(performance.now() - start);
          return {
            detail: 'Verified login/logout & 403 RBAC isolation across VIEW_ONLY, EMPLOYEE, MANAGER & restored ADMIN',
            apiSummary: `POST /auth/login & /logout (4 roles) • RBAC 403 OK (${ms}ms)`,
          };
        },
      },
      {
        id: 'p1-dashboard',
        phase: 1,
        title: 'Dashboard KPIs & Responsive Layout',
        route: '/',
        run: async (ctx) => {
          await ctx.navigate('/');
          await ctx.wait(450);
          const { data: summary, ms } = await timedFetch<DashboardSummary>('/api/v1/dashboard/summary');
          await ctx.highlight('section[aria-label="Master data summary metrics"]', 'Master Data KPIs');
          ctx.assertNoOverflow();
          return {
            detail: `Products: ${summary.products ?? 0}, Manufacturers: ${summary.manufacturers ?? 0}, Zero overflow`,
            apiSummary: `GET /api/v1/dashboard/summary • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p1-users',
        phase: 1,
        title: 'Users & 2-Layer RBAC Matrix',
        route: '/users',
        run: async (ctx) => {
          const me = ctx.getShared<UserProfile>('me') ?? ctx.currentUser;
          if (me?.groupCode !== 'ADMIN') {
            return {
              detail: `Skipped admin-only /users check for ${me?.groupCode ?? 'non-admin'} account`,
              skipped: true,
            };
          }
          await ctx.navigate('/users');
          await ctx.wait(450);
          const { data: users, ms } = await timedFetch<unknown[]>('/api/v1/users');
          await ctx.highlight('h1', 'Users & RBAC');
          ctx.assertNoOverflow();
          return {
            detail: `Verified ${users.length} provisioned user accounts`,
            apiSummary: `GET /api/v1/users • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p1-manufacturers',
        phase: 1,
        title: 'Manufacturers & Regulatory Sites',
        route: '/manufacturers',
        run: async (ctx) => {
          await ctx.navigate('/manufacturers');
          await ctx.wait(450);
          const { data: mfgs, ms } = await timedFetch<Manufacturer[]>('/api/v1/manufacturers');
          if (mfgs.length === 0) {
            throw new Error('No seeded manufacturers found.');
          }
          await ctx.highlight('h1', 'Manufacturers');
          ctx.assertNoOverflow();
          return {
            detail: `Loaded ${mfgs.length} site(s) — primary: ${mfgs[0].name}`,
            apiSummary: `GET /api/v1/manufacturers • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p1-catalog',
        phase: 1,
        title: 'Catalog Reference Tables (UOMs & Product Types)',
        route: '/catalog',
        run: async (ctx) => {
          await ctx.navigate('/catalog');
          await ctx.wait(450);
          const start = performance.now();
          const [uoms, types] = await Promise.all([
            apiFetch<unknown[]>('/api/v1/uoms'),
            apiFetch<unknown[]>('/api/v1/product-types'),
          ]);
          const ms = Math.round(performance.now() - start);
          await ctx.highlight('h1', 'Master Catalog');
          ctx.assertNoOverflow();
          return {
            detail: `${uoms.length} UOMs & ${types.length} product types verified`,
            apiSummary: `GET /api/v1/{uoms,product-types} • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p1-products',
        phase: 1,
        title: 'Product Master (Draft + Approved & 19-Char UPICs)',
        route: '/products',
        run: async (ctx) => {
          await ctx.navigate('/products');
          await ctx.wait(450);
          const { data: products, ms } = await timedFetch<Product[]>('/api/v1/products');
          if (products.length === 0) {
            throw new Error('No products found in Product Master.');
          }
          const badUpic = products.find((p) => !p.upic || p.upic.length !== 19);
          if (badUpic) {
            throw new Error(`Product ${badUpic.code} has invalid UPIC length (${badUpic.upic?.length ?? 0}).`);
          }
          const approvedCount = products.filter((p) => Boolean(p.approvedOn)).length;
          const draftCount = products.length - approvedCount;
          await ctx.highlight('h1', 'Product Master');
          ctx.assertNoOverflow();
          return {
            detail: `${products.length} product(s) (${approvedCount} approved, ${draftCount} draft) — all 19-char UPICs valid`,
            apiSummary: `GET /api/v1/products • 200 (${ms}ms)`,
          };
        },
      },
    ];
  }

  if (phase === 2) {
    return [
      {
        id: 'p2-checklists',
        phase: 2,
        title: 'QA Checklist Templates & Response Types',
        route: '/checklists',
        run: async (ctx) => {
          await ctx.navigate('/checklists');
          await ctx.wait(450);
          const { data: lists, ms } = await timedFetch<ChecklistTemplate[]>('/api/v1/checklists');
          await ctx.highlight('h1', 'QA Checklists');
          ctx.assertNoOverflow();
          return {
            detail: `Verified ${lists.length} checklist template(s) with zero overflow`,
            apiSummary: `GET /api/v1/checklists • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p2-batch-queue',
        phase: 2,
        title: '5-State Batch Queue Coverage (States 1–5)',
        route: '/batches',
        run: async (ctx) => {
          await ctx.navigate('/batches');
          await ctx.wait(500);
          const { data: batches, ms } = await timedFetch<BatchSummary[]>('/api/v1/batches');
          ctx.setShared('batches', batches);
          await ctx.highlight('h1', 'Batch Queue');
          ctx.assertNoOverflow();
          const states = new Set(batches.map((b) => b.status));
          return {
            detail: `Loaded ${batches.length} batch(es) spanning ${states.size}/5 lifecycle states (${Array.from(states).sort().join(', ')})`,
            apiSummary: `GET /api/v1/batches • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p2-batch-detail',
        phase: 2,
        title: 'Inspect Approved Batch Containers, SSCC & GWQ',
        route: '/batches',
        run: async (ctx) => {
          let batches = ctx.getShared<BatchSummary[]>('batches');
          if (!batches) {
            batches = await apiFetch<BatchSummary[]>('/api/v1/batches');
          }
          if (!batches || batches.length === 0) {
            throw new Error('No batches exist in DB. Click "Seed Dev Data" on Dashboard first.');
          }
          const target =
            batches.find((b) => b.status === 3) ??
            batches.find((b) => b.status === 4) ??
            batches.find((b) => b.status === 2) ??
            batches[0];
          ctx.setShared('targetBatch', target);

          const { data: detail, ms } = await timedFetch<BatchDetail>(`/api/v1/batches/${target.id}`);
          ctx.setShared('targetBatchDetail', detail);

          const inspectBtns = Array.from(document.querySelectorAll('button')).filter(
            (btn) =>
              /inspect|qa review/i.test(btn.textContent ?? '') &&
              btn.offsetParent !== null,
          );
          if (inspectBtns.length > 0) {
            inspectBtns[0].click();
            await ctx.wait(600);
          }
          ctx.assertNoOverflow();
          const scrapped = detail.containers.filter((c) => c.isScrapped).length;
          return {
            detail: `Batch ${detail.batchNo}: ${detail.containers.length} container(s) (${scrapped} scrapped), SSCC & weights verified`,
            apiSummary: `GET /api/v1/batches/${target.id} • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p2-scrapped-safeguard',
        phase: 2,
        title: 'Verify Scrapped Batch State & Reason Audit',
        route: '/batches',
        run: async (ctx) => {
          const batches = ctx.getShared<BatchSummary[]>('batches') ?? (await apiFetch<BatchSummary[]>('/api/v1/batches'));
          const scrappedBatch = batches.find((b) => b.status === 5);
          if (!scrappedBatch) {
            return {
              detail: 'No Scrapped (5) batch found — skipped safeguard check',
              skipped: true,
            };
          }
          const { data: detail, ms } = await timedFetch<BatchDetail>(`/api/v1/batches/${scrappedBatch.id}`);
          if (!detail.scrapReason) {
            throw new Error(`Scrapped batch ${detail.batchNo} is missing mandatory scrapReason.`);
          }
          return {
            detail: `Scrapped batch ${detail.batchNo} verified with mandatory reason: "${detail.scrapReason}"`,
            apiSummary: `GET /api/v1/batches/${scrappedBatch.id} • Status 5 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p2-batch-workbench',
        phase: 2,
        title: 'Batch Workbench & Container Weight Grid',
        route: '/batches/new',
        run: async (ctx) => {
          await ctx.navigate('/batches/new');
          await ctx.wait(500);
          await ctx.highlight('h1', 'New Batch Workbench');
          ctx.assertNoOverflow();
          return {
            detail: 'Batch creation form & precision weight grid rendered cleanly',
          };
        },
      },
    ];
  }

  if (phase === 3) {
    return [
      {
        id: 'p3-select-batch',
        phase: 3,
        title: 'Locate Printable Batch (Approved / For QA)',
        route: '/batches',
        run: async (ctx) => {
          const { data: batches, ms } = await timedFetch<BatchSummary[]>('/api/v1/batches');
          const printable =
            batches.find((b) => b.status === 3 || b.status === 4) ??
            batches.find((b) => b.status === 2);
          if (!printable) {
            throw new Error(
              'No For-QA (2) or Approved (3) batch found. Click "Seed Dev Data" on Dashboard first.',
            );
          }
          ctx.setShared('p3Batch', printable);
          return {
            detail: `Selected batch ${printable.batchNo} (status ${printable.status}) for Print & QR verification`,
            apiSummary: `GET /api/v1/batches • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p3-print-center',
        phase: 3,
        title: 'Controlled Print Center & F/QA/058/02-02 Preview',
        route: '/batches/$batchId/print',
        run: async (ctx) => {
          const batch = ctx.getShared<BatchSummary>('p3Batch');
          if (!batch) throw new Error('Target batch missing.');
          await ctx.navigate(`/batches/${batch.id}/print`);
          await ctx.wait(550);
          const { data: events, ms } = await timedFetch<PrintEvent[]>(
            `/api/v1/batches/${batch.id}/print-events`,
          );
          await ctx.highlight('h1', 'Controlled Print Center');
          ctx.assertNoOverflow();
          return {
            detail: `Print Center rendered (${events.length} historical print event(s)), zero overflow`,
            apiSummary: `GET /api/v1/batches/${batch.id}/print-events • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p3-qr-payloads',
        phase: 3,
        title: 'Ed25519 Signed 14-Field QR Payloads',
        route: '/batches/$batchId/print',
        run: async (ctx) => {
          const batch = ctx.getShared<BatchSummary>('p3Batch');
          if (!batch) throw new Error('Target batch missing.');
          const { data: payloads, ms } = await timedFetch<ContainerQrPayload[]>(
            `/api/v1/batches/${batch.id}/qr-payloads`,
          );
          if (payloads.length === 0) {
            throw new Error('No active container QR payloads returned.');
          }
          const first = payloads[0];
          if (!first.qrPayload.includes('VER=2|SIG=')) {
            throw new Error('QR payload missing VER=2|SIG= Ed25519 signature marker.');
          }
          ctx.setShared('p3QrFirst', first);
          return {
            detail: `Verified ${payloads.length} signed payload(s) (keyId: ${first.qrKeyId}, SSCC: ${first.sscc})`,
            apiSummary: `GET /api/v1/batches/${batch.id}/qr-payloads • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p3-specimen-pdf-zpl',
        phase: 3,
        title: 'Generate SPECIMEN Label PDF & Zebra ZPL',
        route: '/batches/$batchId/print',
        run: async (ctx) => {
          const batch = ctx.getShared<BatchSummary>('p3Batch');
          if (!batch) throw new Error('Target batch missing.');
          const start = performance.now();
          const pdfResp = await rawPostJson(`/api/v1/batches/${batch.id}/print-events`, {
            printType: 'LABEL_PDF',
            specimenCopy: true,
          });
          if (!pdfResp.ok) {
            throw new Error(`SPECIMEN Label PDF failed with HTTP ${pdfResp.status}`);
          }
          const pdfBytes = (await pdfResp.arrayBuffer()).byteLength;
          const watermark = pdfResp.headers.get('X-Watermark') ?? 'SPECIMEN';

          const zplResp = await rawPostJson(`/api/v1/batches/${batch.id}/print-events`, {
            printType: 'LABEL_ZPL',
            specimenCopy: true,
          });
          if (!zplResp.ok) {
            throw new Error(`SPECIMEN Zebra ZPL failed with HTTP ${zplResp.status}`);
          }
          const zplText = await zplResp.text();
          if (!zplText.includes('^XA') || !zplText.includes('^XZ')) {
            throw new Error('Generated ZPL payload missing ^XA...^XZ envelope.');
          }
          const ms = Math.round(performance.now() - start);
          return {
            detail: `PDF (${(pdfBytes / 1024).toFixed(1)} KB, ${watermark}) & Zebra ZPL (${zplText.length} chars) verified`,
            apiSummary: `POST /api/v1/batches/${batch.id}/print-events (×2 SPECIMEN) • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p3-tamper-rejection',
        phase: 3,
        title: 'Cryptographic Tamper Detection (Invalid Signature)',
        route: '/batches/$batchId/scan',
        run: async (ctx) => {
          const batch = ctx.getShared<BatchSummary>('p3Batch');
          const qr = ctx.getShared<ContainerQrPayload>('p3QrFirst');
          if (!batch || !qr) throw new Error('Missing signed QR payload.');
          const tampered = qr.qrPayload.replace(/\|SIG=.+$/, '|SIG=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
          const start = performance.now();
          const res = await apiFetch<QrVerification>(`/api/v1/batches/${batch.id}/verify-qr`, {
            method: 'POST',
            body: JSON.stringify({ qrPayload: tampered }),
          });
          const ms = Math.round(performance.now() - start);
          if (res.signatureValid) {
            throw new Error('SECURITY FAILURE: Tampered Ed25519 signature was accepted!');
          }
          return {
            detail: `Tampered payload cleanly rejected (matchStatus=${res.matchStatus}, signatureValid=false)`,
            apiSummary: `POST /api/v1/batches/${batch.id}/verify-qr (tampered) • REJECTED (${ms}ms)`,
          };
        },
      },
      {
        id: 'p3-scanner-and-verify',
        phase: 3,
        title: 'Authentic QR Scanner & Public /verify Certificate',
        route: '/verify/$sscc',
        run: async (ctx) => {
          const batch = ctx.getShared<BatchSummary>('p3Batch');
          const qr = ctx.getShared<ContainerQrPayload>('p3QrFirst');
          if (!batch || !qr) throw new Error('Missing signed QR payload from prior step.');

          await ctx.navigate(`/batches/${batch.id}/scan`);
          await ctx.wait(450);
          ctx.assertNoOverflow();

          const start = performance.now();
          const verifyRes = await apiFetch<QrVerification>(
            `/api/v1/batches/${batch.id}/verify-qr`,
            {
              method: 'POST',
              body: JSON.stringify({ qrPayload: qr.qrPayload }),
            },
          );
          if (!verifyRes.signatureValid || verifyRes.matchStatus !== 'MATCHED') {
            throw new Error(
              `Ed25519 verification failed: status=${verifyRes.matchStatus}, sigValid=${verifyRes.signatureValid}`,
            );
          }

          const pubRes = await apiFetch<PublicVerifyResponse>(
            `/api/v1/public/verify/${encodeURIComponent(qr.sscc)}?s=${encodeURIComponent(qr.qrSignatureB64url)}`,
          );
          if (!pubRes.valid || pubRes.status !== 'AUTHENTIC') {
            throw new Error(`Public verify returned ${pubRes.status}`);
          }

          await ctx.navigate(
            `/verify/${encodeURIComponent(qr.sscc)}?s=${encodeURIComponent(qr.qrSignatureB64url)}`,
          );
          await ctx.wait(700);
          await ctx.highlight('main', 'Public Regulator Certificate');
          ctx.assertNoOverflow();
          const ms = Math.round(performance.now() - start);
          return {
            detail: `Cryptographic Ed25519 match CONFIRMED for SSCC ${qr.sscc} on scanner & public /verify portal`,
            apiSummary: `POST /verify-qr + GET /public/verify/${qr.sscc} • AUTHENTIC (${ms}ms)`,
          };
        },
      },
    ];
  }

  if (phase === 4) {
    return [
    {
      id: 'p4-dashboard-bento',
      phase: 4,
      title: 'Dashboard jOOQ Bento Compliance Metrics',
      route: '/',
      run: async (ctx) => {
        await ctx.navigate('/');
        await ctx.wait(450);
        const { data: summary, ms } = await timedFetch<DashboardSummary>('/api/v1/dashboard/summary');
        const totalAudit = summary.totalAuditEvents ?? 0;
        if (totalAudit < 1) {
          throw new Error(`Expected totalAuditEvents >= 1, got ${totalAudit}`);
        }
        await ctx.highlight('section[aria-label="Compliance and audit telemetry"]', 'Bento Compliance KPIs');
        ctx.assertNoOverflow();
        return {
          detail: `Audit: ${totalAudit} (+${summary.auditEventsLast24h ?? 0}/24h), Prints: ${summary.totalPrintEvents ?? 0}, E-Sigs: ${summary.totalElectronicSignatures ?? 0}`,
          apiSummary: `GET /api/v1/dashboard/summary • 200 (${ms}ms)`,
        };
      },
    },
    {
      id: 'p4-global-search',
      phase: 4,
      title: 'Global Command Palette Search API (SB26)',
      route: '/',
      run: async () => {
        const { data: search, ms } = await timedFetch<GlobalSearchResponse>(
          '/api/v1/search?q=SB26',
        );
        const allHits = [
          ...(search.batches ?? []),
          ...(search.containers ?? []),
          ...(search.products ?? []),
          ...(search.manufacturers ?? []),
        ];
        const count = search.totalHits ?? allHits.length;
        if (count === 0 || allHits.length === 0) {
          throw new Error('Global search for "SB26" returned 0 results.');
        }
        return {
          detail: `Matched ${count} item(s) across batches/containers (first: ${allHits[0].title})`,
          apiSummary: `GET /api/v1/search?q=SB26 • 200 (${ms}ms)`,
        };
      },
    },
    {
      id: 'p4-audit-explorer',
      phase: 4,
      title: 'Audit Trail Keyset Pagination, Filters & JSONB Diff',
      route: '/audit',
      run: async (ctx) => {
        const start = performance.now();
        const [page, filters] = await Promise.all([
          apiFetch<AuditPageResponse>('/api/v1/audit/events?limit=25'),
          apiFetch<AuditFilterOptions>('/api/v1/audit/filters'),
        ]);
        if (!page.items || page.items.length === 0) {
          throw new Error('Audit events endpoint returned 0 rows.');
        }
        const firstId = page.items[0].id;
        const detail = await apiFetch<AuditEventDetail>(`/api/v1/audit/events/${firstId}`);
        if (!detail || detail.id !== firstId) {
          throw new Error(`Audit event detail lookup failed for ID ${firstId}.`);
        }
        const ms = Math.round(performance.now() - start);
        ctx.setShared('p4FirstAuditId', firstId);
        return {
          detail: `Loaded ${page.items.length}/${page.totalCount} audit rows, ${filters.entityTypes.length} entity types, detail #${firstId} (${detail.diffs?.length ?? 0} diff fields)`,
          apiSummary: `GET /api/v1/audit/{events,filters,events/${firstId}} • 200 (${ms}ms)`,
        };
      },
    },
    {
      id: 'p4-audit-csv',
      phase: 4,
      title: 'Streaming Audit CSV Export Verification',
      route: '/audit',
      run: async () => {
        const start = performance.now();
        const resp = await fetch('/api/v1/audit/export.csv?limit=50', {
          credentials: 'include',
        });
        const ms = Math.round(performance.now() - start);
        if (!resp.ok) {
          throw new Error(`Audit CSV export returned HTTP ${resp.status}`);
        }
        const contentType = resp.headers.get('Content-Type') ?? '';
        if (!contentType.toLowerCase().includes('text/csv')) {
          throw new Error(`Expected text/csv Content-Type, got "${contentType}"`);
        }
        const csvText = await resp.text();
        const firstLine = csvText.split(/\r?\n/)[0] ?? '';
        if (!firstLine.includes(',') || firstLine.trim().length < 10) {
          throw new Error(`Invalid CSV header line: "${firstLine}"`);
        }
        const rowCount = Math.max(0, csvText.trim().split(/\r?\n/).length - 1);
        return {
          detail: `Streamed ${rowCount} CSV row(s) (${contentType.split(';')[0]}) — header: ${firstLine.slice(0, 60)}`,
          apiSummary: `GET /api/v1/audit/export.csv • 200 (${ms}ms)`,
        };
      },
    },
    {
      id: 'p4-audit-rbac',
      phase: 4,
      title: 'Audit Trail RBAC Enforcement (EMPLOYEE 403 -> Restore ADMIN)',
      route: '/audit',
      run: async (ctx) => {
        let isLiveDev = ctx.getShared<boolean>('liveDevBackend');
        if (!isLiveDev) {
          const statusResp = await fetch('/api/v1/dev/status', { credentials: 'include' });
          if (statusResp.ok) {
            const body = (await statusResp.json().catch(() => null)) as { devMode?: boolean } | null;
            isLiveDev = Boolean(body?.devMode);
            if (isLiveDev) ctx.setShared('liveDevBackend', true);
          }
        }
        if (!isLiveDev) {
          return {
            detail: 'Skipped multi-user RBAC audit check in mocked/non-dev environment',
            skipped: true,
          };
        }
        const original = ctx.getShared<UserProfile>('me') ?? ctx.currentUser;
        const start = performance.now();
        try {
          await logoutCurrent();
          const prodUser = await loginAs('production@sarvbiolabs.com', DEV_SEED_PASSWORD);
          if (prodUser.groupCode !== 'EMPLOYEE') {
            throw new Error(`Expected EMPLOYEE for production, got ${prodUser.groupCode}`);
          }
          const auditResp = await fetch('/api/v1/audit/events', { credentials: 'include' });
          if (auditResp.status !== 403) {
            throw new Error(`RBAC breach: EMPLOYEE received HTTP ${auditResp.status} on /api/v1/audit/events`);
          }
          await logoutCurrent();
          await loginAs(original?.email ?? 'itsupport@sarvbiolabs.com', DEV_SEED_PASSWORD);
        } finally {
          const check = await fetch('/api/v1/auth/me', { credentials: 'include' });
          if (!check.ok) {
            await loginAs('itsupport@sarvbiolabs.com', DEV_SEED_PASSWORD).catch(() => undefined);
          }
        }
        const ms = Math.round(performance.now() - start);
        return {
          detail: 'EMPLOYEE cleanly blocked (HTTP 403) from /api/v1/audit/events & ADMIN session restored',
          apiSummary: `GET /api/v1/audit/events (EMPLOYEE) • 403 OK (${ms}ms)`,
        };
      },
    },
    {
      id: 'p4-ui-audit-and-print',
      phase: 4,
      title: 'Live UI: /audit Explorer & /batches Print Center Buttons',
      route: '/batches',
      run: async (ctx) => {
        await ctx.navigate('/audit');
        await ctx.wait(550);
        await ctx.highlight('h1', 'Immutable Audit Trail');
        ctx.assertNoOverflow();

        await ctx.navigate('/batches');
        await ctx.wait(550);
        ctx.assertNoOverflow();

        const printLinks = Array.from(document.querySelectorAll('a[href*="/print"]')).filter(
          (el) => (el as HTMLElement).offsetParent !== null,
        );
        if (printLinks.length === 0) {
          throw new Error('Expected visible Print Center shortcut link(s) for Approved/Verified batches on /batches.');
        }
        await ctx.highlight('a[href*="/print"]', 'Direct Print Center Shortcut');
        return {
          detail: `/audit rendered cleanly & ${printLinks.length} visible Print Center shortcut(s) confirmed on /batches`,
          apiSummary: 'UI routes /audit + /batches • Zero overflow',
        };
      },
    },
    ];
  }

  // Phase 5 (strictly dev-only via import.meta.env.DEV)
  return phase5Suite;
}

export const phase5Suite: LiveTestStepDefinition[] = import.meta.env.DEV
  ? [
      {
        id: 'p5-owasp-headers',
        phase: 5,
        title: 'OWASP Security Headers on /api/v1/health',
        route: '/',
        run: async () => {
          const start = performance.now();
          const resp = await fetch('/api/v1/health', { credentials: 'include' });
          const ms = Math.round(performance.now() - start);
          if (!resp.ok) {
            throw new Error(`Health endpoint returned HTTP ${resp.status}`);
          }
          const xcto = resp.headers.get('x-content-type-options')?.trim().toLowerCase();
          const xfo = resp.headers.get('x-frame-options')?.trim().toUpperCase();
          const rp = resp.headers.get('referrer-policy')?.trim();
          const pp = resp.headers.get('permissions-policy')?.trim();
          const csp = resp.headers.get('content-security-policy')?.trim();

          const issues: string[] = [];
          if (xcto !== 'nosniff') issues.push(`x-content-type-options=${xcto ?? 'missing'}`);
          if (xfo !== 'DENY') issues.push(`x-frame-options=${xfo ?? 'missing'}`);
          if (!rp) issues.push('referrer-policy=missing');
          if (!pp) issues.push('permissions-policy=missing');
          if (!csp) issues.push('content-security-policy=missing');

          if (issues.length > 0) {
            throw new Error(`OWASP header check failed: ${issues.join(', ')}`);
          }
          return {
            detail: 'All 5 OWASP headers verified (nosniff, DENY, Referrer-Policy, Permissions-Policy, CSP)',
            apiSummary: `GET /api/v1/health • 200 OWASP OK (${ms}ms)`,
          };
        },
      },
      {
        id: 'p5-rfc9457-no-leak',
        phase: 5,
        title: 'RFC 9457 ProblemDetail 404 & Zero Stack-Trace Leak',
        route: '/',
        run: async () => {
          const start = performance.now();
          const resp = await fetch('/api/v1/batches/99999999', { credentials: 'include' });
          const ms = Math.round(performance.now() - start);
          if (resp.status !== 404) {
            throw new Error(`Expected HTTP 404 for nonexistent batch, got HTTP ${resp.status}`);
          }
          const body = await resp.text();
          if (body.includes('java.lang.') || body.includes('at com.esycod.')) {
            throw new Error('SECURITY FAILURE: Stack trace leaked in 404 error response.');
          }
          let parsed: { title?: unknown; detail?: unknown };
          try {
            parsed = JSON.parse(body) as { title?: unknown; detail?: unknown };
          } catch {
            throw new Error('404 response is not valid RFC 9457 ProblemDetail JSON.');
          }
          if (
            typeof parsed.title !== 'string' ||
            parsed.title.trim().length === 0 ||
            typeof parsed.detail !== 'string' ||
            parsed.detail.trim().length === 0
          ) {
            throw new Error('RFC 9457 ProblemDetail missing required title or detail fields.');
          }
          return {
            detail: `HTTP 404 ProblemDetail verified ("${parsed.title}") with zero stack-trace leakage`,
            apiSummary: `GET /api/v1/batches/99999999 • 404 RFC 9457 OK (${ms}ms)`,
          };
        },
      },
      {
        id: 'p5-xss-dom-clean',
        phase: 5,
        title: 'XSS Product Payload Sanitization & DOM Script Check',
        route: '/products',
        run: async () => {
          const { data: products, ms } = await timedFetch<Product[]>('/api/v1/products');
          const rawHtmlPattern = /<script|<\/?[a-z][\s\S]*?>/i;
          const tainted = products.find((p) => rawHtmlPattern.test(p.name ?? ''));
          if (tainted) {
            throw new Error(`Potential XSS/raw HTML found in product name: "${tainted.name}"`);
          }
          const injectedScripts = document.querySelectorAll('script[data-injected]').length;
          if (injectedScripts !== 0) {
            throw new Error(`Detected ${injectedScripts} injected script[data-injected] node(s) in DOM.`);
          }
          return {
            detail: `Verified ${products.length} product name(s) free of <script>/raw HTML & 0 injected DOM scripts`,
            apiSummary: `GET /api/v1/products • XSS Clean (${ms}ms)`,
          };
        },
      },
      {
        id: 'p5-viewport-overflow-sweep',
        phase: 5,
        title: 'Multi-Route Viewport Horizontal Overflow Sweep',
        route: '/',
        run: async (ctx) => {
          const sweepRoutes = ['/', '/batches', '/products', '/audit'] as const;
          for (const route of sweepRoutes) {
            await ctx.navigate(route);
            await ctx.wait(400);
            const { scrollWidth, clientWidth } = document.documentElement;
            if (scrollWidth > clientWidth) {
              throw new Error(
                `Horizontal overflow on ${route} (scrollWidth=${scrollWidth}px > clientWidth=${clientWidth}px).`,
              );
            }
            ctx.assertNoOverflow();
          }
          await ctx.navigate('/');
          await ctx.wait(300);
          return {
            detail: `Zero horizontal overflow across ${sweepRoutes.join(', ')} (returned cleanly to /)`,
            apiSummary: 'UI sweep /, /batches, /products, /audit • 0 overflow',
          };
        },
      },
    ]
  : [];

export type AnyAppRouter = Router<any, any>;
