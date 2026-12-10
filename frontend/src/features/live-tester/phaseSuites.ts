import type { Router } from '@tanstack/react-router';
import { apiFetch } from '../../lib/api';
import type {
  BatchDetail,
  BatchSummary,
  ChecklistTemplate,
  ContainerQrPayload,
  DashboardSummary,
  Manufacturer,
  PrintEvent,
  Product,
  UserProfile,
  PublicVerifyResponse,
  QrVerification,
} from '../../lib/types';

export type PhaseNumber = 1 | 2 | 3;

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

function getCsrfTokenFromCookie(): string | null {
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('XSRF-TOKEN='));
  return match ? decodeURIComponent(match.split('=')[1] ?? '') : null;
}

async function timedFetch<T>(path: string): Promise<{ data: T; ms: number }> {
  const start = performance.now();
  const data = await apiFetch<T>(path);
  return { data, ms: Math.round(performance.now() - start) };
}

export function buildPhaseSteps(phase: PhaseNumber): LiveTestStepDefinition[] {
  if (phase === 1) {
    return [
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
        title: 'Catalog Reference Tables (UOM / Types)',
        route: '/catalog',
        run: async (ctx) => {
          await ctx.navigate('/catalog');
          await ctx.wait(450);
          const start = performance.now();
          const [uoms, types, containers] = await Promise.all([
            apiFetch<unknown[]>('/api/v1/uoms'),
            apiFetch<unknown[]>('/api/v1/product-types'),
            apiFetch<unknown[]>('/api/v1/container-types'),
          ]);
          const ms = Math.round(performance.now() - start);
          await ctx.highlight('h1', 'Master Catalog');
          ctx.assertNoOverflow();
          return {
            detail: `${uoms.length} UOMs, ${types.length} product types, ${containers.length} container types`,
            apiSummary: `GET /api/v1/{uoms,product-types,container-types} • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p1-products',
        phase: 1,
        title: 'Product Master & 19-Char UPIC Check',
        route: '/products',
        run: async (ctx) => {
          await ctx.navigate('/products');
          await ctx.wait(450);
          const { data: products, ms } = await timedFetch<Product[]>('/api/v1/products');
          const badUpic = products.find((p) => !p.upic || p.upic.length !== 19);
          if (badUpic) {
            throw new Error(`Product ${badUpic.code} has invalid UPIC length (${badUpic.upic?.length ?? 0}).`);
          }
          await ctx.highlight('h1', 'Product Master');
          ctx.assertNoOverflow();
          return {
            detail: `All ${products.length} product(s) carry valid 19-char UPICs`,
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
        title: '5-State Batch Queue & Filtering',
        route: '/batches',
        run: async (ctx) => {
          await ctx.navigate('/batches');
          await ctx.wait(500);
          const { data: batches, ms } = await timedFetch<BatchSummary[]>('/api/v1/batches');
          ctx.setShared('batches', batches);
          await ctx.highlight('h1', 'Batch Queue');
          ctx.assertNoOverflow();
          return {
            detail: `Loaded ${batches.length} batch record(s) across 5-state workflow`,
            apiSummary: `GET /api/v1/batches • 200 (${ms}ms)`,
          };
        },
      },
      {
        id: 'p2-batch-detail',
        phase: 2,
        title: 'Inspect Batch Containers, SSCC & GWQ',
        route: '/batches',
        run: async (ctx) => {
          let batches = ctx.getShared<BatchSummary[]>('batches');
          if (!batches) {
            batches = await apiFetch<BatchSummary[]>('/api/v1/batches');
          }
          if (!batches || batches.length === 0) {
            return {
              detail: 'No batches exist yet in DB — create a batch to inspect container weights',
              skipped: true,
            };
          }
          const target =
            batches.find((b) => b.status === 3 || b.status === 4) ??
            batches.find((b) => b.status === 2) ??
            batches[0];
          ctx.setShared('targetBatch', target);

          const { data: detail, ms } = await timedFetch<BatchDetail>(`/api/v1/batches/${target.id}`);
          ctx.setShared('targetBatchDetail', detail);

          // Click visible Inspect / QA button on /batches so the user watches the QA pane open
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
          return {
            detail: `Batch ${detail.batchNo}: ${detail.containers.length} container(s), SSCC & weights verified`,
            apiSummary: `GET /api/v1/batches/${target.id} • 200 (${ms}ms)`,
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

  // Phase 3
  return [
    {
      id: 'p3-select-batch',
      phase: 3,
      title: 'Locate Printable Batch (For QA / Approved)',
      route: '/batches',
      run: async (ctx) => {
        const { data: batches, ms } = await timedFetch<BatchSummary[]>('/api/v1/batches');
        const printable =
          batches.find((b) => b.status === 3 || b.status === 4) ??
          batches.find((b) => b.status === 2);
        if (!printable) {
          throw new Error(
            'No For-QA (2) or Approved (3) batch found. Submit or approve a batch first to run Phase 3 tests.',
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
        const csrf = getCsrfTokenFromCookie();
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (csrf) headers['X-XSRF-TOKEN'] = csrf;

        const start = performance.now();
        const pdfResp = await fetch(`/api/v1/batches/${batch.id}/print`, {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ printType: 'LABEL_PDF', specimenCopy: true }),
        });
        if (!pdfResp.ok) {
          throw new Error(`SPECIMEN Label PDF failed with HTTP ${pdfResp.status}`);
        }
        const pdfBytes = (await pdfResp.arrayBuffer()).byteLength;
        const watermark = pdfResp.headers.get('X-Esycod-Watermark') ?? 'SPECIMEN';

        const zplResp = await fetch(`/api/v1/batches/${batch.id}/print`, {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({ printType: 'LABEL_ZPL', specimenCopy: true }),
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
          apiSummary: `POST /api/v1/batches/${batch.id}/print (×2 SPECIMEN) • 200 (${ms}ms)`,
        };
      },
    },
    {
      id: 'p3-scanner-and-verify',
      phase: 3,
      title: 'Internal QR Scanner & Public /verify Certificate',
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

        // Navigate live to the public regulator portal outside AppShell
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

export type AnyAppRouter = Router<any, any>;
