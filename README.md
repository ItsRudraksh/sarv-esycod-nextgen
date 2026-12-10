# ESYCOD NextGen — Pharmaceutical API QR Traceability & 21 CFR Part 11 Platform

Modern enterprise rebuild of the ESYCOD API Batch & QR Traceability platform for **M/s Sarv Biolabs Private Limited** (Kala Amb, Himachal Pradesh, India — Drug Licence `S-MNB/08/07`). **Phases 0–5 Complete & Production Ready.**

## Tech Stack (100% Native Windows 10/11 Dev — Zero Docker, Zero WSL)

| Layer          | Technology & Pinned Versions                                                                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend**    | Java 25 LTS (Eclipse Temurin) • Spring Boot `4.2.0` • Spring Security 7 • Hibernate ORM `7.4.15` (`ddl-auto: validate`, `open-in-view: false`) • Jackson 3 (`tools.jackson.*`) • Flyway 11 • jOOQ `3.21+` • OpenPDF `2.0.3` • ZXing `3.5.3` |
| **Database**   | PostgreSQL `18.0` (native Windows service `postgresql-x64-18`)                                                                                                                                                                              |
| **Frontend**   | Node.js 24 LTS • pnpm 10 • Vite `8.4` • React `19.2` • TypeScript `5.8` • Tailwind CSS v4 (`@tailwindcss/vite`) • TanStack (`Router`, `Query`, `Table`, `Form`, `Virtual`) • shadcn/ui (`new-york`, Radix + CVA + `cmdk`) • `html5-qrcode`  |
| **Testing**    | JUnit 5 + Spring Boot Test (`.\mvnw.cmd test`) • Playwright `1.59` across 6 viewports (iPhone Duo Outer/Inner/Split + Desktop) • Dev-Only In-Browser Live E2E Runner (Phases 1–5)                                                           |
| **Production** | Hostinger Ubuntu 24.04/26.04 LTS • Caddy `2.11.9` (`deploy/Caddyfile`) • native `systemd` (`deploy/esycod-api.service`) • atomic release script (`deploy/deploy-hostinger.sh`)                                                              |

## Key Capabilities (Phases 1–5 Complete)

- **Phase 1 — Identity, 2-Layer RBAC & Master Data**: Session + Cookie CSRF (`XSRF-TOKEN`), Argon2id hashing, 5-attempt 30-min lockout, 15-min idle lock, Users & RBAC matrix, Manufacturers, Categories/Types/UOMs, Products with 19-char GS1 UPIC & QA approval.
- **Phase 2 — 5-State Batch Workflow & 21 CFR Part 11 E-Signatures**: Production → For QA → Approved → Verified / Scrapped lifecycle, dynamic container weight grid (`NUMERIC(12,4)`), GWQ tolerance checks, configurable QA checklists (`YES_NO_NA`, `DROPDOWN`, `MULTI_CHOICE`), dual-component password re-entry e-signatures with SHA-256 digests.
- **Phase 3 — Ed25519 Signed QR Engine & Controlled Print Center**: 14-field canonical `VER=2|SIG=...` signed QR codes, watermarked Label PDF (`Format No: F/QA/058/02-02`), Packing Slip PDF, Zebra ZPL output, e-signature reprint controls, internal camera/manual QR scanner, and public `/verify/$sscc` regulator portal.
- **Phase 4 — Immutable Audit Explorer (jOOQ), Bento Dashboard & `Ctrl+K` Command Palette**: Keyset-paginated, virtualized (`/audit`) compliance ledger with recursive JSONB diff drawer, streaming CSV export (`/api/v1/audit/export.csv`) with CWE-1236 formula guard, `Ctrl+K` global search across batches/SSCCs/products/manufacturers, and Operations Bento Dashboard.
- **Phase 5 — OWASP Hardening, 6-Viewport iPhone Duo QA, Legacy ETL & Hostinger Go-Live**:
  - Strict OWASP security headers (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`, prod-only HSTS) and zero stack-trace RFC 9457 `ProblemDetail` enforcement.
  - Full 6-viewport Playwright visual & touch-target QA suite (`frontend/e2e/phase5-production-qa.spec.ts`).
  - Deterministic legacy MySQL-to-PostgreSQL ETL script (`scripts/migrate-legacy.ps1`) with `-DryRun` self-test & reconciliation reporting.
  - Hostinger Ubuntu Caddy TLS 1.3 + `systemd` deployment bundle (`deploy/Caddyfile`, `deploy/esycod-api.service`, `deploy/api.env.example`, `deploy/deploy-hostinger.sh`).

## Quick Start (Native Windows PowerShell 7+)

### 1. Start Backend (`dev` profile — auto-seeds users, checklists, products & 5-state batches)

```powershell
cd C:\Coding\Sarv\esycod-nextgen\backend
Get-Content .env.local | Where-Object { $_ -and $_ -notmatch '^\s*#' } | ForEach-Object {
    $k, $v = $_.Split('=', 2)
    Set-Item "Env:$($k.Trim())" $v.Trim()
}
$env:SPRING_PROFILES_ACTIVE = "dev"
.\mvnw.cmd spring-boot:run
```

### 2. Start Frontend (`http://localhost:5173`)

```powershell
cd C:\Coding\Sarv\esycod-nextgen\frontend
pnpm install
pnpm dev
```

## Automated Verification & Dry-Run Commands

```powershell
# 1. Backend unit, crypto, ZPL, JSONB diff, CSV sanitization & OWASP hardening tests
cd C:\Coding\Sarv\esycod-nextgen\backend
.\mvnw.cmd test

# 2. Frontend production build
cd C:\Coding\Sarv\esycod-nextgen\frontend
pnpm build

# 3. Full 6-viewport Playwright responsive & E2E suites
pnpm exec playwright test

# 4. Legacy MySQL-to-PostgreSQL ETL dry-run self-test
cd C:\Coding\Sarv\esycod-nextgen
pwsh .\scripts\migrate-legacy.ps1 -DryRun
```

## Production Deployment (Hostinger Ubuntu 24.04/26.04 LTS)

1. Copy `deploy/api.env.example` to `/etc/esycod/api.env` and populate production PostgreSQL & Ed25519 keys.
2. Install `deploy/esycod-api.service` to `/etc/systemd/system/esycod-api.service` and `deploy/Caddyfile` to `/etc/caddy/Caddyfile`.
3. Build `backend/target/esycod-api-*.jar` (`.\mvnw.cmd clean package -DskipTests`) and `frontend/dist` (`pnpm build`), upload to the server, and run `sudo ./deploy/deploy-hostinger.sh`.

## Project Documentation

- [`00_PROJECT_MEMORY_AND_STATE.md`](./00_PROJECT_MEMORY_AND_STATE.md) — Complete codebase architecture ledger, API map, deployment inventory, lessons learned, and phase tracker.
- [`AGENTS.md`](./AGENTS.md) — Repository engineering, security, 21 CFR Part 11, and iPhone Duo responsiveness constitution.


### Phase 6 — Deep Audit Closure & Polish
- **RBAC Guard**: `@PreAuthorize("@perm.canManageBatch(authentication)")` enforced on `POST /api/v1/batches/{batchId}/verify-qr`.
- **PostgreSQL Sessions & OpenAPI**: `spring-boot-starter-session-jdbc` + Flyway `V2__phase6_spring_session_and_uoms.sql` (45 ISO UOMs + `SPRING_SESSION` tables) + `springdoc-openapi-starter-webmvc-ui` 3.2.1 (dev-only).
- **Cross-Browser QR Scanner**: Native `BarcodeDetector` + automatic `html5-qrcode` fallback + printed label photo upload with WebP proof compression.
- **Radix shadcn/ui & Emil/Impeccable Polish**: Full Radix `Checkbox`, `Label`, `Tabs`, `Select`, `active:scale-[0.97]` tactile press feedback, zero `transition-all`, `@container` queries, global `Ctrl+S` save shortcut, and `@tanstack/react-form` integration.

### Phase 7 — Official shadcn/ui CLI, Dark Mode, Human-First UX Copy, Custom 404 & Installable PWA
- **Official shadcn/ui CLI**: Full migration across all 14 screens to official shadcn components (`Select`, `Checkbox`, `Textarea`, `Tabs`, `Alert`, `Skeleton`, `Empty`, `Tooltip`, `DropdownMenu`, `Sonner`).
- **Clinical Dark Mode**: OKLCH Light/Dark/System theme switcher (`next-themes`) across authenticated shell, login, public verification portal, and custom 404 page.
- **Human-First Copy & States**: Plain operational terminology across all pages with standardized `<Skeleton>`, `<Alert>`, and `<Empty>` states plus `<Tooltip>` hints on key actions.
- **Installable PWA**: `vite-plugin-pwa` manifest, Sarv Biolabs icons (`192px`, `512px`, maskable, Apple Touch), `PwaUpdatePrompt` reload toast, and production Caddy service-worker headers.
- **Visual Audit**: Run `pnpm exec playwright test e2e/phase7-visual-audit.spec.ts --project="desktop-standard"` to capture all screens across mobile, tablet, desktop, and dark mode into `frontend/audit-screenshots/`.
