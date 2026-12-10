# ESYCOD NextGen — Project Memory & Living State File

**Last Updated**: 2026-12-10  
**Current Phase**: Phase 0 Complete (Verified Green) — Ready to Start Phase 1 (On User Approval)  
**Target Client / Tenant**: M/s Sarv Biolabs Private Limited (Kala Amb, HP & Panchkula, HR, India)

---

## 1. Cross-Workspace Sync Architecture (Finalized)

- **Single Source of Truth**:
  - **Local Code Repo**: `C:\Coding\Sarv\esycod-nextgen`
  - **Private GitHub Repo**: `https://github.com/ItsRudraksh/sarv-esycod-nextgen.git` (user pushes verified commits after each phase)
  - **Google Drive Plan & Sync Bus**: `ESYCOD_NextGen_Dev_Plan` (synced locally at `C:\Coding\Sarv\ESYCOD_NextGen_Dev_Plan`)
- **Delivery Loop (Zero Drag-and-Drop)**:
  1. Assistant builds the phase (using subagents for parallel backend/frontend work where helpful) and outputs **one idempotent PowerShell 7+ phase-apply script** (`Phase_0X_Apply.ps1`) into `ESYCOD_NextGen_Dev_Plan/08_Phase_Wise_Execution_Plans/`.
  2. User runs `.\Phase_0X_Apply.ps1` from `C:\Coding\Sarv\esycod-nextgen` to apply all new/updated files cleanly.
  3. User runs `.\mvnw.cmd spring-boot:run` + `pnpm dev` + tests locally, reports any pre-run/runtime errors or UI review feedback.
  4. Once approved, user commits & pushes to GitHub, and assistant updates `00_PROJECT_MEMORY_AND_STATE` (Drive + Workspace) before starting the next phase.

## 2. Verified Environment & Stack (Phase 0 Complete)

- **OS & Policy**: Native Windows 10/11 (**Zero Docker, Zero WSL**), PowerShell 7+ (`.ps1`) scripts only. Production later on Hostinger Ubuntu 24.04/26.04 LTS + Caddy 2.11.9.
- **Backend**: Java `25.0.5.1` (Eclipse Temurin) | Spring Boot `4.2.0` (`spring-boot-starter-webmvc`, `spring-boot-starter-flyway`, `spring-boot-starter-security`, `spring-boot-starter-data-jpa`, `spring-boot-starter-jooq`, `spring-boot-starter-validation`, `spring-boot-starter-actuator`) | Hibernate ORM `7.4.15.Final` | Tomcat `11.0.27` | PostgreSQL `18.0` (`esycod_dev` & `esycod_test`, least-privilege role `esycod_app`).
- **Database Status**: Flyway `V1__init_esycod_schema.sql` validated and applied (`Current version of schema "public": 1`). 15 tables + 3 immutability triggers + Sarv Biolabs seed data live.
- **Security Config Verified**: Spring Security 7 `.csrf(csrf -> csrf.spa().csrfTokenRepository(csrfRepo))` with `Secure`/`SameSite=Lax` + `Argon2PasswordEncoder`.
- **Frontend**: Vite `8.4.2` (437ms startup) + React `19.2` + TypeScript `5.8` + Tailwind CSS `v4` (`@tailwindcss/vite`) + TanStack (`Query`, `Router`, `Table`, `Form`, `Virtual`) + Playwright iPhone Duo viewport matrix (`382x580`, `594x368`, `385x571`, `669x867`, `951x585`, `1440x900`).
- **Installed Agent Skills (18 installed + 2 UI suites queued)**:
  - 16 verified `skills.sh` skills installed in `.agents/skills/` & `.claude/skills/` (`vercel-react-best-practices`, `vercel-composition-patterns`, `web-design-guidelines`, `shadcn`, `tailwind-design-system`, `typescript-advanced-types`, `tanstack-query-best-practices`, `vite`, `spring-boot`, `java-testing`, `supabase-postgres-best-practices`, `security-and-hardening`, `api-and-interface-design`, `observability-and-instrumentation`, `auth-security-reviewer`, `playwright-best-practices`).
  - 2 custom project skills installed: `esycod-pharma-compliance`, `iphone-duo-responsive-audit`.
  - **Finalized Anti-Slop UI Skill Pairing (install via `06-install-antislop-ui-skills.ps1`)**:
    1. **`pbakaus/impeccable`** (Full Suite — 62 deterministic anti-slop rules, `PRODUCT.md`/`DESIGN.md`, `critique`, `audit`, `polish`, `/impeccable live` for Vite).
    2. **`emilkowalski/skills`** (User's pick — 21 UI/motion skills including `emil-design-eng`, `mobile-native`, `gestures`, `apple-design`, `fix-layout-shift`, `break-ui`, `review-animations`).

## 3. Sarv Biolabs Brand Identity (Researched from sarvbiolabs.com)

- **Company**: M/s Sarv Biolabs Private Limited (est. 2005) — WHO-GMP, ISO, Council of Europe CEP, US DMF certified manufacturer of Phytochemicals, APIs, and Oncology Intermediates (Kala Amb, HP & Panchkula, HR).
- **Drug Licence**: `S-MNB/08/07` | **GSTIN**: `02AAICS6960Q1ZQ` | **Label Format**: `Format No: F/QA/058/02-02`
- **Brand Tokens for Anti-Slop UI**:
  - Signature Primary Accent: `#01AFEF` (Sarv Cyan — paired with accessible deep clinical cyan/slate OKLCH scale for WCAG AA/AAA text)
  - Background / Surface: Clean clinical white (`#FFFFFF`) & subtle cool gray surfaces (`#F8FAFC`)
  - Neutral Text: Slate (`#0F172A` headings, `#475569` / `#69727D` secondary)
  - Typography: **`Manrope`** (headings & UI body) + **`JetBrains Mono`** (Batch Nos, 19-char UPIC/SSCC, 4-decimal weights)
  - Aesthetic Direction: Calm, clinical precision pharma workbench — zero neon/purple AI gradients, zero decorative clutter.

## 4. Phase Progress Tracker

- [x] **Phase 0**: Research, Architecture Plan, Native Windows Scripts, Repo Scaffold, Flyway V1 Applied, Backend + Frontend Verified Green
- [x] **Phase 1**: Authentication, 2-Layer RBAC + 5-Attempt Lockout + Idle Guard, Seeded Users, Master Data (Manufacturers, Categories, Types, UOMs, Products) & Anti-Slop shadcn/ui Responsive App Shell
- [x] **Phase 2**: Batch 5-State Workflow Engine (`1..5`), Dynamic `batch_containers` Grid (fixing legacy `uomPrecision` & orphaned DOM bugs), QA Checklists & 21 CFR Part 11 Dual-Component Electronic Signatures
- [ ] **Phase 3**: Ed25519 Signed 14-Field QR Engine, Public `/verify/{sscc}` Portal, POST-Audited Label/Packing Slip PDF & Zebra ZPL Print Center, Camera QR Scanner + WebP Proof Capture
- [ ] **Phase 4**: Immutable Audit Trail Explorer (jOOQ + TanStack Table/Virtual over 162k+ rows), Dashboard KPIs & Command Palette (`Cmd/Ctrl+K`)
- [ ] **Phase 5**: Full iPhone Duo + Multi-Device Playwright Visual QA, OWASP & Part 11 Hardening Audit, Legacy MySQL-to-PostgreSQL ETL Migration & Hostinger Ubuntu + Caddy 2.11.9 Go-Live
