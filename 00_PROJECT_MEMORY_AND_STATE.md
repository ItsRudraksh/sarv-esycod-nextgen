# ESYCOD NextGen — Project Memory & Execution State

**Last Updated**: 2026-12-10
**Current Phase**: Phase 3.5 Delivered (Live In-Browser E2E Phase Test Runner + Tab Recording) — Ready for Phase 4
**Client**: M/s Sarv Biolabs Private Limited (Kala Amb, Himachal Pradesh, India — Drug Lic: `S-MNB/08/07`)

---

## Locked Environment & Versions (100% Native Windows 10/11 — ZERO Docker, ZERO WSL)

- **Workspace**: `C:\Coding\Sarv\esycod-nextgen`
- **Google Drive Plan Folder**: `C:\Coding\Sarv\ESYCOD_NextGen_Dev_Plan`
- **GitHub Remote**: `https://github.com/ItsRudraksh/sarv-esycod-nextgen.git`
- **Java**: Eclipse Temurin JDK 25 LTS (`25.0.2+10`)
- **Backend**: Spring Boot `4.2.0` + Hibernate ORM `7.4.15` + Jackson 3 (`tools.jackson.*`) + Flyway 11 + jOOQ + OpenPDF `2.0.3` + ZXing `3.5.3`
- **Database**: PostgreSQL `18.0` (native Windows service `postgresql-x64-18`, DB `esycod_nextgen`, user `esycod_app`)
- **Frontend**: Node.js 24 LTS + pnpm 10 + Vite 8.4 + React 19.2 + TypeScript 5.8 + Tailwind CSS v4 + TanStack (Router, Query, Table, Form, Virtual) + shadcn/ui (Radix + CVA) + `html5-qrcode` + Playwright 1.59
- **Visual System**: Sarv Biolabs Clinical (`#01AFEF` cyan accent, `#0077A8` WCAG AA primary, `#FFFFFF`/`#F8FAFC` surfaces, `#0F172A` slate text, `Manrope` + `JetBrains Mono`)
- **Responsive Target**: 100% iPhone Duo (`382×580`, `594×368`, `385×571`, `669×867`, `951×585`, `1440×900`), zero horizontal overflow, zero `screen.width`, zero `100vh`, zero `dangerouslySetInnerHTML`.

---

## Phase Completion Tracker

- [x] **Phase 0**: Environment Bootstrap, Schema (`V1__init_esycod_schema.sql`), Master Seed (`V2__seed_sarv_master_data.sql`), Health Check
- [x] **Phase 1**: Session/CSRF Auth, 2-Layer RBAC, Idle Lock, Users, Manufacturers, Catalog, Products & 19-char UPIC (`06fd165`)
- [x] **Phase 2**: 5-State Batch Lifecycle, Container Weight Grid & GWQ Precision, QA Checklists, 21 CFR Part 11 E-Signatures (`12f54e7` / `f380cb5`)
- [x] **Phase 3**: Ed25519 Signed 14-Field QR Engine, Controlled Label PDF (`F/QA/058/02-02`) & Zebra ZPL Print Center, Packing Slip PDF, Audited Reprints with E-Signature, Internal QR Scanner, Public Regulator `/verify/$sscc` Portal
- [x] **Phase 3.5**: Live In-Browser Automated E2E Phase Test Runner (Dashboard per-phase & full-suite triggers, persistent HUD across routes including `/verify`, DOM spotlighting, JSON report export, optional `.webm` browser tab recording)
- [ ] **Phase 4**: Immutable Audit Trail Explorer (jOOQ + TanStack Virtual over 162k+ rows), Global Command Palette (`Ctrl+K`), Compliance Reporting & CSV/PDF Exports
- [ ] **Phase 5**: Full iPhone Duo Visual QA, OWASP ASVS Hardening, Legacy Data ETL Migration & Native Windows Caddy TLS Go-Live
