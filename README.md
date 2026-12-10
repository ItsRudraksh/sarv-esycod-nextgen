# ESYCOD NextGen — Pharmaceutical API QR Traceability & 21 CFR Part 11 Platform

Modern enterprise rebuild of the ESYCOD API Batch & QR Traceability platform for **M/s Sarv Biolabs Private Limited** (Kala Amb, Himachal Pradesh, India — Drug Licence `S-MNB/08/07`).

## Tech Stack (100% Native Windows 10/11 Dev — Zero Docker, Zero WSL)

| Layer          | Technology & Pinned Versions                                                                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend**    | Java 25 LTS (Eclipse Temurin) • Spring Boot `4.2.0` • Spring Security 7 • Hibernate ORM `7.4.15` (`ddl-auto: validate`, `open-in-view: false`) • Jackson 3 (`tools.jackson.*`) • Flyway 11 • jOOQ `3.20+` • OpenPDF `2.0.3` • ZXing `3.5.3` |
| **Database**   | PostgreSQL `18.0` (native Windows service `postgresql-x64-18`)                                                                                                                                                                              |
| **Frontend**   | Node.js 24 LTS • pnpm 10 • Vite `8.4` • React `19.2` • TypeScript `5.8` • Tailwind CSS v4 (`@tailwindcss/vite`) • TanStack (`Router`, `Query`, `Table`, `Form`, `Virtual`) • shadcn/ui (`new-york`, Radix + CVA + `cmdk`) • `html5-qrcode`  |
| **Testing**    | JUnit 5 + Spring Boot Test (`.\mvnw.cmd test`) • Playwright `1.59` across 6 viewports (iPhone Duo Outer/Inner/Split + Desktop) • Dev-Only In-Browser Live E2E Runner (Phases 1–4)                                                           |
| **Production** | Hostinger Ubuntu 24.04/26.04 LTS • Caddy `2.11.9` (`deploy/Caddyfile`) • native `systemd` (`deploy/esycod-api.service`)                                                                                                                     |

## Key Capabilities (Phases 1–4 Live)

- **Phase 1 — Identity, 2-Layer RBAC & Master Data**: Session + Cookie CSRF (`XSRF-TOKEN`), Argon2id hashing, 5-attempt 30-min lockout, 15-min idle lock, Users & RBAC matrix, Manufacturers, Categories/Types/UOMs, Products with 19-char GS1 UPIC & QA approval.
- **Phase 2 — 5-State Batch Workflow & 21 CFR Part 11 E-Signatures**: Production → For QA → Approved → Verified / Scrapped lifecycle, dynamic container weight grid (`NUMERIC(12,4)`), GWQ tolerance checks, configurable QA checklists (`YES_NO_NA`, `DROPDOWN`, `MULTI_CHOICE`), dual-component password re-entry e-signatures with SHA-256 digests.
- **Phase 3 — Ed25519 Signed QR Engine & Controlled Print Center**: 14-field canonical `VER=2|SIG=...` signed QR codes, watermarked Label PDF (`Format No: F/QA/058/02-02`), Packing Slip PDF, Zebra ZPL output, e-signature reprint controls, internal camera/manual QR scanner, and public `/verify/$sscc` regulator portal.
- **Phase 4 — Immutable Audit Explorer (jOOQ), Bento Dashboard & `Ctrl+K` Command Palette**:
  - Keyset-paginated, virtualized (`@tanstack/react-virtual`) **Audit Trail Explorer (`/audit`)** with recursive JSONB before/after diff inspector, linked electronic signatures, and streaming CSV export (`/api/v1/audit/export.csv`) with CWE-1236 formula neutralization.
  - Global **`Ctrl+K` / `Cmd+K` Command Palette** (`cmdk` + shadcn `Command`) searching Batches, Container SSCCs, Products, and Manufacturers via jOOQ (`GET /api/v1/search?q=`).
  - **Operations Bento Dashboard** featuring real-time jOOQ compliance KPIs, Pending QA Action Queue, and Recent Electronic Signatures ledger.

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

## Development Accounts (`SPRING_PROFILES_ACTIVE=dev` ONLY)

All 5 seeded accounts use password `SarvDev@2026!` in the `dev` profile only:

| Email                        | Role / Group | Department   | Capabilities                                                                       |
| ---------------------------- | ------------ | ------------ | ---------------------------------------------------------------------------------- |
| `itsupport@sarvbiolabs.com`  | `ADMIN`      | `IT_SUPPORT` | Full admin, product/batch approve, label/packing print, reprint, audit trail, seed |
| `qa@sarvbiolabs.com`         | `MANAGER`    | `QUALITY`    | Approve product & batch, print label & packing slip, audit trail                   |
| `works@sarvbiolabs.com`      | `MANAGER`    | `PRODUCTION` | Print label & packing slip, audit trail                                            |
| `production@sarvbiolabs.com` | `EMPLOYEE`   | `PRODUCTION` | Create/edit batches & containers, submit for QA                                    |
| `dispatch@sarvbiolabs.com`   | `VIEW_ONLY`  | `DISPATCH`   | Read-only verification & batch visibility                                          |

## Dev-Only Live E2E Phase Test Runner

When running in development (`SPRING_PROFILES_ACTIVE=dev` + `pnpm dev`), the **Phase 1–5 Platform Readiness** card on the Dashboard exposes:

- **Seed Dev Data** — idempotently ensures 4 API products (3 approved + 1 draft) and 5 batches covering all 5 lifecycle states (`1 For Production`, `2 For QA`, `3 Approved`, `4 Verified`, `5 Scrapped`) with Ed25519-signed containers.
- **Test** (per phase 1–4) & **Test Full (Ph 1–4)** — executes real in-browser navigation, multi-user login/logout RBAC 403 isolation checks, DOM spotlighting, zero-overflow assertions, SPECIMEN PDF/ZPL generation, Ed25519 tamper rejection, public `/verify/$sscc`, jOOQ Bento metrics, Global Search (`SB26`), Audit Trail pagination + diff + CSV export + `EMPLOYEE` 403 guard, and Print Center shortcut visibility.
- **Record Tab** — optional native browser tab recording (`.webm`) + downloadable JSON test report.

> **Production Safety**: Both `DevSampleDataSeeder` / `DevToolsController` (`@Profile("dev")`) and the frontend Live Test Runner UI (`import.meta.env.DEV`) are completely excluded from production builds.

## Automated Verification Commands

```powershell
# Backend unit, crypto, ZPL, JSONB diff & CSV sanitization tests
cd C:\Coding\Sarv\esycod-nextgen\backend
.\mvnw.cmd test

# Frontend production build
cd C:\Coding\Sarv\esycod-nextgen\frontend
pnpm build

# Playwright 6-viewport responsive & E2E suites
pnpm exec playwright test e2e/phase2-batches.spec.ts e2e/phase3-qr-verify.spec.ts e2e/phase35-live-tester.spec.ts e2e/phase4-audit-cmdk.spec.ts
```

## Project Documentation

- [`00_PROJECT_MEMORY_AND_STATE.md`](./00_PROJECT_MEMORY_AND_STATE.md) — Complete codebase architecture ledger, API map, seeded dataset inventory, lessons learned, and phase tracker.
- [`AGENTS.md`](./AGENTS.md) — Repository engineering, security, 21 CFR Part 11, and iPhone Duo responsiveness constitution.
