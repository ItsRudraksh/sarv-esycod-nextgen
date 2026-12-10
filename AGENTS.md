# ESYCOD NextGen — Repository Constitution (`AGENTS.md`)

All AI coding agents working on this repository MUST follow these non-negotiable engineering, security, and compliance rules.

## 1. Environment & Platform Rules (STRICT)
- **Native Windows 10/11 Development ONLY**: NEVER generate `Dockerfile`, `docker-compose.yml`, Testcontainers, or WSL/bash-only dev scripts.
- All developer automation scripts MUST be **PowerShell 7+ (`.ps1`)** with `#Requires -Version 7.0`.
- Production runs on **Hostinger Ubuntu 24.04/26.04 LTS** with **Caddy 2.11.9** (`deploy/Caddyfile`) and native `systemd` (`deploy/esycod-api.service`).

## 2. Backend Rules (`backend/` — Java 25 LTS + Spring Boot 4.2.0)
- **Persistence**: Hybrid **Spring Data JPA (Hibernate ORM 7)** for transactional writes/aggregates + **jOOQ 3.20+** for complex reporting/audit queries + **Flyway** for schema migrations.
  - NEVER use `ddl-auto: update` or `create`; always `ddl-auto: validate` and `open-in-view: false`.
  - NEVER use removed Hibernate 6/legacy methods (`Session#save`, `Session#update`, `Session#saveOrUpdate`); use JPA `persist`/`merge`.
- **Security (Spring Security 7.1/7.2)**:
  - Always configure `CookieCsrfTokenRepository.withHttpOnlyFalse()` with explicit `Secure=true` (prod) / `SameSite=Lax` paired with `SpaCsrfTokenRequestHandler` (avoid `.csrf(csrf -> csrf.spa())` overriding custom cookie settings per Spring Security issue #18718).
  - Use `Argon2PasswordEncoder` for passwords. Never store auth tokens in `localStorage`.
  - Enforce 2-layer RBAC (`user_groups` + capability booleans + `is_active` + `expire_on`) via `@PreAuthorize` on every controller/service method.
  - NEVER mutate state (including print audits!) via HTTP `GET`. Use `POST`/`PUT`/`PATCH`/`DELETE`.
  - NEVER leak stack traces in `prod`; return RFC 9457 `ProblemDetail`.
- **21 CFR Part 11 Compliance**:
  - Production Approval, QA Approval, Batch/Container Scrap, and Label Reprints MUST require dual-component e-signature verification (password re-entry + meaning/reason) and write an immutable row to `electronic_signatures` + `audit_events` (with before/after JSONB diff).
  - Never modify or delete rows in `audit_events`, `electronic_signatures`, or `print_events`.

## 3. Frontend Rules (`frontend/` — Vite 8.4 + React 19.2 + Tailwind v4)
- **TanStack Suite**: Use TanStack Query v5 (server state), TanStack Router SPA (with Zod `validateSearch`), TanStack Table v8/v9, TanStack Form (with Zod/Standard Schema), TanStack Virtual, TanStack Hotkeys, and TanStack Pacer. Do NOT introduce TanStack Start.
- **Pre-Built UI Libraries First**: Always compose from **shadcn/ui (v4)**, **Shadcn React Table / Niko Table**, and **21st.dev** blocks before writing custom UI from scratch. Use **Aceternity UI / React Bits** only sparingly on login/KPI surfaces with `prefers-reduced-motion` support.
- **Tailwind CSS v4**: CSS-first `@import "tailwindcss";` and `@theme inline`. NEVER create `tailwind.config.js`.
- **XSS & Precision Hygiene**:
  - NEVER use `dangerouslySetInnerHTML`.
  - Respect dynamic `batch.uomPrecision` (1–4 decimals) across all container weight fields (`tare_weight`, `gross_weight`, `net_weight`, `gross_weight_qa`).

## 4. Multi-Device & iPhone Duo (Foldable) Responsiveness
- NEVER size layouts from `screen.width` (Safari 27.1 on iPhone Duo keeps `screen.width` at `466` after unfolding).
- NEVER use `100vh`; use `min-h-dvh`, `svh`, and `max-h-[85dvh]`.
- Use Tailwind v4 `@container` queries, `env(safe-area-inset-*)`, minimum `44x44px` touch targets, and card views below `640px`.
- Verify every UI change via Playwright across: `382x580` (Duo Outer Portrait), `594x368` (Duo Outer Landscape), `385x571` (Duo Split View), `669x867` (Duo Inner Portrait), `951x585` (Duo Inner Landscape — keep central fold crease gutter clear), and `1440x900` (Desktop).
