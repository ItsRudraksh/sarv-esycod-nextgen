# ESYCOD NextGen — Project Memory, Architecture Ledger & Execution State

**Last Updated**: 2026-12-10
**Current Phase**: **Phase 4 Delivered** (jOOQ Immutable Audit Trail Explorer, Streaming CSV Export, Global Search & `Ctrl+K` Command Palette, Operations Bento Dashboard, Print Center UX Fix & Phase 4 Live E2E Suite) — **Ready for Phase 5**
**Client**: M/s Sarv Biolabs Private Limited (Kala Amb, Himachal Pradesh, India — Drug Lic: `S-MNB/08/07`)
**GitHub Remote**: `https://github.com/ItsRudraksh/sarv-esycod-nextgen.git`

---

## 1. Locked Environment & Platform Rules (STRICT)

- **100% Native Windows 10/11 Development**: ZERO Docker, ZERO WSL, ZERO Testcontainers. All automation scripts are PowerShell 7+ (`#Requires -Version 7.0`).
- **Workspace**: `C:\Coding\Sarv\esycod-nextgen` | **Drive Plan Folder**: `C:\Coding\Sarv\ESYCOD_NextGen_Dev_Plan`
- **Backend**: Java 25 LTS • Spring Boot `4.2.0` • Spring Security 7 • Hibernate ORM `7.4.15` (`ddl-auto: validate`, `open-in-view: false`) • Jackson 3 (`tools.jackson.databind.json.JsonMapper`, NEVER `com.fasterxml.jackson`) • Flyway 11 • jOOQ (`DSLContext`) • OpenPDF `2.0.3` • ZXing `3.5.3`
- **Database**: PostgreSQL `18.0` (native Windows service `postgresql-x64-18`, Flyway schema `V1__init_esycod_schema.sql`)
- **Frontend**: Node.js 24 LTS • pnpm 10 • Vite `8.4` • React `19.2` • TypeScript `5.8` • Tailwind CSS v4 (`@tailwindcss/vite`) • TanStack (`Router`, `Query`, `Table`, `Form`, `Virtual` — no Zustand) • shadcn/ui (`new-york`, `components.json`, Radix + CVA + `cmdk`) • `html5-qrcode` • Playwright `1.59`
- **Design & Responsive Contract**: Sarv Biolabs Clinical (`#01AFEF` cyan accent, `#0077A8` WCAG AA primary, `#FFFFFF`/`#F8FAFC` surfaces, `#0F172A` slate text, `Manrope` + `JetBrains Mono`), zero `screen.width`, zero `100vh`, zero `dangerouslySetInnerHTML`, zero horizontal overflow across all 6 iPhone Duo & Desktop viewports (`382×580`, `594×368`, `385×571`, `669×867`, `951×585`, `1440×900`).

---

## 2. Backend Module & API Map (`backend/src/main/java/com/esycod/platform/`)

| Package | Key Classes | Endpoints & Responsibilities |
|---|---|---|
| `security/` | `SecurityConfig`, `AuthController`, `ElectronicSignatureService`, `LoginAttemptService`, `PermissionEvaluatorBean`, `SpaCsrfTokenRequestHandler` | Session + Cookie CSRF (`XSRF-TOKEN`), Argon2 password hashing, 5-attempt lockout, `@perm.isAdmin`/`@perm.isManager`/capability guards, `POST /api/v1/auth/{login,logout,reauth}`, `GET /api/v1/auth/{csrf,me}`, 21 CFR Part 11 `electronic_signatures` SHA-256 canonical snapshots |
| `audit/` | `AuditService`, `AuditExplorerController`, `AuditQueryRepository`, `AuditExplorerDtos`, `JsonDiffCalculator` | Immutable `audit_events` logging + **jOOQ keyset-paginated Explorer**: `GET /api/v1/audit/events`, `GET /api/v1/audit/events/{id}` (with recursive Jackson 3 JSONB diff & linked e-signatures), `GET /api/v1/audit/filters`, `GET /api/v1/audit/export.csv` (streaming `fetchLazy()` + CWE-1236 formula neutralization + `AUDIT_EXPORT` audit log). Restricted to `ADMIN` & `MANAGER`. |
| `search/` | `GlobalSearchController`, `GlobalSearchRepository`, `GlobalSearchDtos` | `GET /api/v1/search?q=&limit=` — jOOQ cross-entity search across `batches`, `batch_containers` (SSCC/seal/container no), `products` (code/name/UPIC/CAS), and `manufacturers` powering `Ctrl+K` Command Palette |
| `dashboard/` | `DashboardMetricsRepository` + `common/DashboardSummaryController` | `GET /api/v1/dashboard/summary` — jOOQ operational & compliance aggregates: 5-state batch counts, 24h audit & QR verification telemetry, print/reprint counts, total e-signatures, top 5 `pendingQaQueue`, and top 6 `recentSignatures` |
| `org/` | `UserController`, `ManufacturerController`, `OrgReferenceController`, `DevUserSeeder` (`@Profile("dev")`, `@Order(10)`) | `/api/v1/users/**` (`ADMIN` only), `/api/v1/manufacturers/**`, `/api/v1/org/**`, 5 dev accounts + 3 default QA checklists |
| `masterdata/` | `ProductController`, `UomController`, `ProductTypeController`, `CategoryController`, `UpicGenerator` | `/api/v1/products/**` (19-char GS1 UPIC generation + QA approval), `/api/v1/uoms`, `/api/v1/product-types`, `/api/v1/categories` |
| `checklist/` | `ChecklistController`, `ChecklistService` | `/api/v1/checklists/**` (`YES_NO_NA`, `DROPDOWN`, `MULTI_CHOICE` templates + batch inspection responses) |
| `batch/` | `BatchController`, `BatchService`, `BatchStateMachine`, `SsccGenerator`, `WeightPrecisionValidator` | `/api/v1/batches/**` — 5-state lifecycle (`1 For Production`, `2 For QA`, `3 Approved`, `4 Verified`, `5 Scrapped`), container GWQ tolerance validation, dual e-signatures, eager Ed25519 container signing on QA approval |
| `qr/` | `Ed25519QrSigner` | 14-field canonical payload (`UPIC|API|BRAND|MFG|ADD|BATCH|SIZE|MFG_DATE|EXP_DATE|SSCC|LICENCE|STORAGE|GROSS_WEIGHT|NET_WEIGHT|VER=2|SIG=...`), Ed25519 signing/verification, ZXing QR matrix PNG rendering |
| `printing/` | `PrintingController`, `PrintingService`, `LabelPdfGenerator`, `ZplLabelGenerator` | `POST /api/v1/batches/{id}/print-events` (`LABEL_PDF` `F/QA/058/02-02`, `LABEL_ZPL`, `PACKING_SLIP`), `GET /api/v1/batches/{id}/print-events`, `GET /api/v1/batches/{id}/qr-payloads`; watermarks (`SPECIMEN`, `CONTROLLED COPY`, `REPRINT #N`) with mandatory Part 11 e-signature on reprints |
| `verification/` | `VerificationController`, `VerificationService` | `POST /api/v1/batches/{id}/verify-qr`, `GET /api/v1/batches/{id}/verifications`, public `GET /api/v1/public/verify/{sscc}?s={sig}` |
| `dev/` | `DevSampleDataSeeder` (`@Profile("dev")`, `@Order(20)`), `DevToolsController` (`@Profile("dev")`) | **DEV ONLY**: `GET /api/v1/dev/status`, `POST /api/v1/dev/seed` — seeds 4 products (3 approved, 1 draft) + 5 batches spanning all 5 lifecycle states (`SB26-DEV-P1`, `SB26-DEV-QA2`, `SB26-DEV-AP3`, `SB26-DEV-VR4`, `SB26-DEV-SC5`) with signed & scrapped containers |

---

## 3. Frontend Route, Component & Feature Map (`frontend/src/`)

- **shadcn/ui Primitives (`components/ui/`)**: Configured via `frontend/components.json` (`new-york`, Tailwind v4, `lucide` icons) — `badge`, `button`, `card`, `checkbox`, `command` (`cmdk`), `dialog`, `input`, `label`, `select`, `separator` (`@radix-ui/react-separator`), `sheet`, `tabs`, `textarea`. All future UI primitives must use `pnpm dlx shadcn@latest add <component>` without overwriting `src/index.css` clinical tokens.
- **Global Command Palette (`components/command/CommandPalette.tsx`)**: Mounted in `AppShell.tsx` with `Ctrl+K` / `Cmd+K` keyboard shortcut + visible desktop sidebar & mobile header search triggers; debounced `GET /api/v1/search?q=` across Batches (including direct Print Center & QR Scanner shortcuts for Approved/Verified batches), Containers/SSCCs, Products, and Manufacturers.
- **Root & Public Routes**: `/login` (`LoginPage`), `/verify/$sscc?s=...` (`PublicVerifyPage` — public outside `AppShell`, zero login required)
- **AppShell Routes**:
  - `/` (`DashboardPage`) — Operations Bento Dashboard with live jOOQ compliance KPIs, Pending QA Action Queue, Recent Electronic Signatures feed, Master Data KPIs, Phase 1–5 Readiness + **Dev-Only Live E2E Phase Test Runner** (`import.meta.env.DEV`)
  - `/batches` (`BatchListPage` + `BatchQaPanel` + `ESignatureModal`) — Direct **Print** & **Scan** shortcuts on desktop table rows, mobile cards, and the top action strip of `BatchQaPanel` for Approved/Verified batches
  - `/batches/new` & `/batches/$batchId/edit` (`BatchWorkbenchPage`)
  - `/batches/$batchId/print` (`PrintCenterPage`), `/batches/$batchId/scan` (`ScannerPage`)
  - `/audit` (`AuditExplorerPage` + `AuditDiffDrawer`, `ADMIN` & `MANAGER` only) — TanStack Virtual + `useInfiniteQuery` keyset pagination, filter toolbar, side-by-side JSONB diff inspector, linked e-signatures, streaming CSV export
  - `/checklists` (`ChecklistsPage`), `/products` (`ProductsPage`), `/manufacturers` (`ManufacturersPage`), `/catalog` (`CatalogPage`), `/users` (`UsersPage`, `ADMIN` only)
- **Dev-Only Live Test Runner (`features/live-tester/`)**:
  - `LiveTestRunnerContext.tsx`, `LiveTestRunnerHud.tsx`, `phaseSuites.ts`
  - Gated strictly by `import.meta.env.DEV` (tree-shaken out of production builds).
  - Covers Phases 1–4 (`Test Phase 1..4` & `Test Full (Ph 1–4)`): dev auto-seeding, multi-user login/logout & 403 RBAC isolation (`VIEW_ONLY`, `EMPLOYEE`, `MANAGER`, `ADMIN`), all 5 batch states, SPECIMEN PDF/ZPL, Ed25519 tamper rejection, public `/verify/$sscc`, jOOQ Bento dashboard metrics, Global Search (`SB26`), Audit Explorer keyset pagination + diff + streaming CSV export + `EMPLOYEE` 403 audit guard, visible Print Center shortcuts on `/batches`, optional `.webm` tab recording, and JSON report export.

---

## 4. Resolved Pitfalls & Engineering Memory

1. **Jackson 3 Only**: Spring Boot 4.2 uses `tools.jackson.databind.json.JsonMapper`; never import `com.fasterxml.jackson.*`.
2. **Vite Proxy `/verify` Collision**: `frontend/vite.config.ts` must ONLY proxy `/api` (never `/verify`), otherwise Vite intercepts SPA navigation to `/verify/$sscc`.
3. **Dynamic Canonical QR Payload**: `BatchContainer` persists `qrSignatureB64url` and `qrKeyId` only (never `qrPayload`); `Ed25519QrSigner.buildCanonicalPayload(batch, container)` reconstructs the canonical string dynamically.
4. **Playwright Responsive Locators**: When a page renders a desktop table (`hidden sm:block`) before mobile cards (`sm:hidden`), always use `.locator('visible=true').first()` in E2E tests.
5. **Catalog Endpoints**: Phase 1 catalog endpoints are `/api/v1/uoms`, `/api/v1/product-types`, and `/api/v1/categories` (no `/api/v1/container-types` endpoint).
6. **Print Center & QR Scanner Discoverability**: Always keep direct Print Center (`/batches/$batchId/print`) and QR Scanner (`/batches/$batchId/scan`) buttons immediately visible in the `BatchQaPanel` header strip and batch list row/card actions for Approved (`3`) and Verified (`4`) batches.
7. **State Management Architecture**: TanStack Query + TanStack Router search params + React component state handle all server/UI state cleanly — Zustand is intentionally omitted.

---

## 5. Phase Completion Tracker & Git History

- [x] **Phase 0**: Native Windows 10/11 Bootstrap, PostgreSQL 18 + Flyway `V1__init_esycod_schema.sql`, Health Check
- [x] **Phase 1 (`06fd165`)**: Session/CSRF Auth, 2-Layer RBAC, Idle Lock, Users, Manufacturers, Catalog, Products & 19-Char UPIC
- [x] **Phase 2 (`12f54e7` / `f380cb5`)**: 5-State Batch Lifecycle, Container Weight Grid & GWQ Precision, QA Checklists, 21 CFR Part 11 E-Signatures
- [x] **Phase 3 (`719e42b`)**: Ed25519 Signed 14-Field QR Engine, Controlled Label PDF (`F/QA/058/02-02`) & Zebra ZPL Print Center, Packing Slip PDF, Audited Reprints with E-Signature, Internal QR Scanner, Public Regulator `/verify/$sscc` Portal
- [x] **Phase 3.5 (`7d5ea8c`) & Phase 3.6 (`77b6976`)**: Strict Dev-Only Live In-Browser E2E Phase Test Runner HUD + Tab Recording + Automatic 5-State Dev Seeder + Persistent Dev Ed25519 Keypair + Full Docs Sync
- [x] **Phase 4 (Current)**: jOOQ Immutable Audit Trail Explorer (keyset pagination, recursive JSONB diff viewer, streaming CSV export with CWE-1236 formula guard), Global Search & `Ctrl+K` Command Palette (`cmdk` + shadcn `Command`/`Separator`), Operations Bento Dashboard KPIs + Pending QA Queue + Recent E-Signatures, Print Center/Scanner UX shortcut fix on `/batches`, Phase 4 Dev Live E2E suite (`Test Full (Ph 1–4)`), and 6-viewport Playwright spec (`e2e/phase4-audit-cmdk.spec.ts`)
- [ ] **Phase 5**: Full iPhone Duo Visual QA, OWASP ASVS Hardening, Legacy MySQL-to-PostgreSQL ETL Migration & Hostinger Ubuntu Caddy TLS Go-Live
