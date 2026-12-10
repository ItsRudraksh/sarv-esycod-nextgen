# ESYCOD NextGen — Project Memory, Architecture Ledger & Execution State

**Last Updated**: 2026-12-10
**Current Phase**: **Phase 5 Delivered — ALL PHASES (0–5) COMPLETE & PRODUCTION READY** (OWASP Hardening, 6-Viewport iPhone Duo QA, Legacy MySQL-to-PostgreSQL ETL Migration & Hostinger Caddy TLS Go-Live)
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
| `security/` | `SecurityConfig`, `AuthController`, `ElectronicSignatureService`, `LoginAttemptService`, `PermissionEvaluatorBean`, `SpaCsrfTokenRequestHandler` | Session + Cookie CSRF (`XSRF-TOKEN`), Argon2id password hashing, 5-attempt lockout, OWASP security headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`, prod-only HSTS), `@perm.isAdmin`/`@perm.isManager`/capability guards, `POST /api/v1/auth/{login,logout,reauth}`, `GET /api/v1/auth/{csrf,me}`, 21 CFR Part 11 `electronic_signatures` |
| `audit/` | `AuditService`, `AuditExplorerController`, `AuditQueryRepository`, `AuditExplorerDtos`, `JsonDiffCalculator` | Immutable `audit_events` logging + jOOQ keyset-paginated Explorer: `GET /api/v1/audit/events`, `GET /api/v1/audit/events/{id}` (recursive Jackson 3 JSONB diff + linked e-signatures), `GET /api/v1/audit/filters`, `GET /api/v1/audit/export.csv` (streaming `fetchLazy()` + CWE-1236 formula guard + `AUDIT_EXPORT` audit log). Restricted to `ADMIN` & `MANAGER`. |
| `search/` | `GlobalSearchController`, `GlobalSearchRepository`, `GlobalSearchDtos` | `GET /api/v1/search?q=&limit=` — jOOQ cross-entity search across `batches`, `batch_containers` (SSCC/seal/container no), `products` (code/name/UPIC/CAS), and `manufacturers` powering `Ctrl+K` Command Palette |
| `dashboard/` | `DashboardMetricsRepository` + `common/DashboardSummaryController` | `GET /api/v1/dashboard/summary` — jOOQ operational & compliance aggregates: 5-state batch counts, 24h audit & QR verification telemetry, print/reprint counts, total e-signatures, top 5 `pendingQaQueue`, and top 6 `recentSignatures` |
| `common/` | `GlobalExceptionHandler`, `HealthController`, `TextSanitizer` | RFC 9457 `ProblemDetail` with zero stack-trace/SQL leakage, `TextSanitizer.sanitizePlainText(...)` XSS neutralization, `/api/v1/health` |
| `org/` | `UserController`, `ManufacturerController`, `OrgReferenceController`, `DevUserSeeder` (`@Profile("dev")`, `@Order(10)`) | `/api/v1/users/**` (`ADMIN` only), `/api/v1/manufacturers/**`, `/api/v1/org/**`, 5 dev accounts + 3 default QA checklists |
| `masterdata/` | `ProductController`, `UomController`, `ProductTypeController`, `CategoryController`, `UpicGenerator` | `/api/v1/products/**` (19-char GS1 UPIC generation + QA approval), `/api/v1/uoms`, `/api/v1/product-types`, `/api/v1/categories` |
| `checklist/` | `ChecklistController`, `ChecklistService` | `/api/v1/checklists/**` (`YES_NO_NA`, `DROPDOWN`, `MULTI_CHOICE` templates + batch inspection responses) |
| `batch/` | `BatchController`, `BatchService`, `BatchStateMachine`, `SsccGenerator`, `WeightPrecisionValidator` | `/api/v1/batches/**` — 5-state lifecycle (`1 For Production`, `2 For QA`, `3 Approved`, `4 Verified`, `5 Scrapped`), container GWQ tolerance validation, dual e-signatures, eager Ed25519 container signing on QA approval |
| `qr/` | `Ed25519QrSigner` | 14-field canonical payload (`UPIC|API|BRAND|MFG|ADD|BATCH|SIZE|MFG_DATE|EXP_DATE|SSCC|LICENCE|STORAGE|GROSS_WEIGHT|NET_WEIGHT|VER=2|SIG=...`), Ed25519 signing/verification, ZXing QR matrix PNG rendering |
| `printing/` | `PrintingController`, `PrintingService`, `LabelPdfGenerator`, `ZplLabelGenerator` | `POST /api/v1/batches/{id}/print-events` (`LABEL_PDF` `F/QA/058/02-02`, `LABEL_ZPL`, `PACKING_SLIP`), `GET /api/v1/batches/{id}/print-events`, `GET /api/v1/batches/{id}/qr-payloads`; watermarks (`SPECIMEN`, `CONTROLLED COPY`, `REPRINT #N`) with mandatory Part 11 e-signature on reprints |
| `verification/` | `VerificationController`, `VerificationService` | `POST /api/v1/batches/{id}/verify-qr`, `GET /api/v1/batches/{id}/verifications`, public `GET /api/v1/public/verify/{sscc}?s={sig}` |
| `dev/` | `DevSampleDataSeeder` (`@Profile("dev")`, `@Order(20)`), `DevToolsController` (`@Profile("dev")`) | **DEV ONLY**: `GET /api/v1/dev/status`, `POST /api/v1/dev/seed` — seeds 4 products (3 approved, 1 draft) + 5 batches spanning all 5 lifecycle states (`SB26-DEV-P1`, `SB26-DEV-QA2`, `SB26-DEV-AP3`, `SB26-DEV-VR4`, `SB26-DEV-SC5`) with signed & scrapped containers |

---

## 3. Production Deployment & Legacy ETL Assets

- **`deploy/Caddyfile`**: Caddy 2.11+ production reverse proxy for `sarv.esycod.com` with automatic Let's Encrypt TLS 1.3 + HTTP/3, strict OWASP headers + Google Fonts CSP, `/api/*` proxy to `127.0.0.1:8080`, `/actuator/*` 404 block, SPA fallback for `/verify/$sscc` and all frontend routes, and structured JSON access logging.
- **`deploy/esycod-api.service`**: Hardened Linux `systemd` service unit running Java 25 with ZGC (`-XX:+UseZGC`), `EnvironmentFile=/etc/esycod/api.env`, and strict sandboxing (`NoNewPrivileges`, `ProtectSystem=strict`, `PrivateTmp`).
- **`deploy/api.env.example`**: Documented production environment variable template (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `ESYCOD_QR_PRIVATE_KEY_B64`, `ESYCOD_QR_PUBLIC_KEY_B64`, `ESYCOD_QR_KEY_ID`, `SPRING_PROFILES_ACTIVE=prod`).
- **`deploy/deploy-hostinger.sh`**: Hostinger Ubuntu 24.04/26.04 LTS atomic release script with JAR backup, `frontend/dist` sync, `caddy validate` + reload, `esycod-api.service` restart, `/actuator/health/readiness` polling, and automatic rollback on failure.
- **`scripts/migrate-legacy.ps1`**: Native Windows PowerShell 7+ (`#Requires -Version 7.0`) deterministic legacy MySQL-to-PostgreSQL ETL script with `-DryRun` (default) and `-Apply` modes, HTML/XSS stripping, 19-char UPIC normalization, `Net = Gross - Tare` container weight validation, chunked `psql \copy` archival for 162,159+ `activity_logs` -> `audit_events`, and JSON reconciliation report output (`etl-reconciliation-report.json`).

---

## 4. Resolved Pitfalls & Engineering Memory

1. **Jackson 3 Only**: Spring Boot 4.2 uses `tools.jackson.databind.json.JsonMapper`; never import `com.fasterxml.jackson.*`.
2. **Vite & Caddy `/verify` SPA Routing**: Neither `frontend/vite.config.ts` nor `deploy/Caddyfile` should proxy `/verify/*` to Spring Boot — `/verify/$sscc` is a public TanStack Router SPA route calling `/api/v1/public/verify/{sscc}`.
3. **jOOQ Generic Variance**: Use `var` when capturing jOOQ `dsl.select(...).fetch()` (`Result<RecordN<...>>`) and `.fetchLazy()` (`Cursor<RecordN<...>>`) rather than invariant `List<Record>` or `Cursor<Record>`.
4. **Dynamic Canonical QR Payload**: `BatchContainer` persists `qrSignatureB64url` and `qrKeyId` only; `Ed25519QrSigner.buildCanonicalPayload(batch, container)` reconstructs the canonical string dynamically.
5. **Playwright Responsive Locators**: Always use `.locator('visible=true').first()` when desktop tables (`hidden sm:block`) precede mobile cards (`sm:hidden`).
6. **State Management Architecture**: TanStack Query + TanStack Router search params + React component state handle all server/UI state cleanly — Zustand is intentionally omitted.

---

## 5. Phase Completion Tracker & Git History

- [x] **Phase 0**: Native Windows 10/11 Bootstrap, PostgreSQL 18 + Flyway `V1__init_esycod_schema.sql`, Health Check
- [x] **Phase 1 (`06fd165`)**: Session/CSRF Auth, 2-Layer RBAC, Idle Lock, Users, Manufacturers, Catalog, Products & 19-Char UPIC
- [x] **Phase 2 (`12f54e7` / `f380cb5`)**: 5-State Batch Lifecycle, Container Weight Grid & GWQ Precision, QA Checklists, 21 CFR Part 11 E-Signatures
- [x] **Phase 3 (`719e42b`)**: Ed25519 Signed 14-Field QR Engine, Controlled Label PDF (`F/QA/058/02-02`) & Zebra ZPL Print Center, Packing Slip PDF, Audited Reprints with E-Signature, Internal QR Scanner, Public Regulator `/verify/$sscc` Portal
- [x] **Phase 3.5 (`7d5ea8c`) & Phase 3.6 (`77b6976`)**: Strict Dev-Only Live In-Browser E2E Phase Test Runner HUD + Tab Recording + Automatic 5-State Dev Seeder + Persistent Dev Ed25519 Keypair + Docs Sync
- [x] **Phase 4 (`2bc5e4f`)**: jOOQ Immutable Audit Trail Explorer (keyset pagination, recursive JSONB diff viewer, streaming CSV export with CWE-1236 formula guard), Global Search & `Ctrl+K` Command Palette (`cmdk` + shadcn `Command`/`Separator`), Operations Bento Dashboard, Print Center/Scanner UX fix on `/batches`, Phase 4 Live E2E & Playwright spec
- [x] **Phase 5 (Current — Production Ready)**: OWASP Security Headers & Prod Cookie/HSTS Hardening (`SecurityConfig`, `application-prod.yml`, `SecurityHardeningTest`), Full 6-Viewport iPhone Duo Playwright Production QA Suite (`e2e/phase5-production-qa.spec.ts`), Dev Live E2E Phase 5 checks (`Test Full (Ph 1–5)`), Deterministic Legacy MySQL-to-PostgreSQL ETL Script (`scripts/migrate-legacy.ps1`), and Hostinger Ubuntu Caddy TLS + systemd Deployment Suite (`deploy/Caddyfile`, `deploy/esycod-api.service`, `deploy/api.env.example`, `deploy/deploy-hostinger.sh`)


## Phase 6: Deep Audit Remediation, Radix shadcn/ui Parity, Spring Session JDBC & Cross-Browser QR Fallback (Completed 2026-12-10)
- **RBAC Security Closure**: Added `@PreAuthorize("@perm.canManageBatch(authentication)")` to `POST /api/v1/batches/{batchId}/verify-qr` in `VerificationController.java`, blocking `VIEW_ONLY` users from mutating QR verifications, with JUnit 5 tests in `SecurityHardeningTest.java`.
- **PostgreSQL Persistent Sessions & OpenAPI 3.1**: Added `spring-boot-starter-session-jdbc` + `springdoc-openapi-starter-webmvc-ui:3.2.1` (Spring Boot 4.2 / Jackson 3 native; disabled in `application-prod.yml`). Added Flyway `V2__phase6_spring_session_and_uoms.sql` creating `SPRING_SESSION` / `SPRING_SESSION_ATTRIBUTES` tables and seeding the remaining 40 ISO UOM codes (45 total: 5 Active + 40 Inactive matching `ESYCOD_Platform_Deep_Study_Report.pdf` §3.1 & §9.2).
- **Cross-Browser QR Scanner & Label Photo Upload**: Upgraded `ScannerPage.tsx` with automatic `html5-qrcode` live-camera fallback for Safari/iPhone Duo/Firefox + `<input type="file" accept="image/*">` printed label photo decoding & `< 150 KB` WebP forensic proof capture.
- **Full Radix shadcn/ui Primitives**: Upgraded `checkbox.tsx`, `label.tsx`, `tabs.tsx`, and `select.tsx` to real `@radix-ui/react-*` primitives (`@radix-ui/react-checkbox`, `@radix-ui/react-label`, `@radix-ui/react-tabs`, `@radix-ui/react-select`).
- **Impeccable & Emil Design Engineering Craft + TanStack Form**: Removed the last `transition-all` (`LiveTestRunnerHud.tsx`), added `active:scale-[0.97]` tactile press feedback (`button.tsx`), added global `Ctrl+S` / `Cmd+S` save shortcut (`useSaveShortcut.ts`), expanded `@container` queries (`ManufacturersPage`, `BatchListPage`, `ProductsPage`, `ScannerPage`), and wired `@tanstack/react-form` into `ManufacturersPage.tsx`.

## Phase 7: Official shadcn/ui CLI Migration, Dark Mode, UX Copywriting, Custom 404, Tooltips & Installable PWA (Delivered 2026-12-10)
- **Official shadcn/ui CLI Migration**: Migrated every page (`AppShell`, `LoginPage`, `IdleLockModal`, `PublicVerifyPage`, `CommandPalette`, `CatalogPage`, `ManufacturersPage`, `ProductsPage`, `UsersPage`, `AuditExplorerPage`, `AuditDiffDrawer`, `BatchListPage`, `BatchQaPanel`, `BatchWorkbenchPage`, `ESignatureModal`, `ChecklistsPage`, `DashboardPage`, `PrintCenterPage`, `ScannerPage`) to official shadcn CLI components (`Select`, `Checkbox`, `Textarea`, `Tabs`, `Alert`, `Skeleton`, `Empty`, `Tooltip`, `DropdownMenu`, `Sonner`). Zero `NativeSelect`, zero `transition-all`, zero `as any`.
- **OKLCH Dark Mode**: Added `@custom-variant dark (&:is(.dark *));` with a calibrated clinical OKLCH `.dark` palette in `index.css`, `next-themes` `ThemeProvider` in `main.tsx`, and a shadcn `ThemeToggle` dropdown (Light / Dark / System) across `AppShell`, `LoginPage`, `PublicVerifyPage`, and `NotFoundPage`.
- **Human-First Copywriting & Optimized States**: Replaced dev-centric phrasing (*"Phase 2/4/5"*, *"jOOQ"*, *"JSONB"*, *"Keyset-paginated"*, *"Append-Only Trigger Enforced"*, *"2-Layer RBAC"*) with clear operational copy and standardized `<Skeleton>` loading, `<Alert variant="destructive">` error, and `<Empty>` empty states.
- **Custom 404 Page**: Added branded `NotFoundPage.tsx` wired to TanStack Router (`notFoundComponent` + `defaultNotFoundComponent`).
- **Installable PWA**: Configured `vite-plugin-pwa` (`registerType: 'prompt'`) in `vite.config.ts`, generated Sarv Biolabs icons (`favicon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`), added `PwaUpdatePrompt.tsx` Sonner update toast, updated `index.html` Apple/PWA meta tags, and added `sw.js`/`manifest.webmanifest` headers + `worker-src`/`manifest-src` CSP in `deploy/Caddyfile`.
- **Visual Audit Ready**: Extended `frontend/e2e/phase7-visual-audit.spec.ts` to capture all 14 screens across mobile, tablet, and desktop plus dark-mode samples (`desktop-standard` project).
