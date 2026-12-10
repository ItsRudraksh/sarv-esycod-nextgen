---
name: iphone-duo-responsive-audit
description: Audits ESYCOD NextGen UI screens for full multi-device and Apple iPhone Duo (Safari 27.1 foldable) responsiveness before marking any frontend task complete.
---

# iPhone Duo & Multi-Device Responsive Audit

Before completing any frontend page, dialog, form, or data table, verify every rule below:

1. **Mandatory Viewport Matrix (Playwright)**:
   - `382x580` — iPhone Duo Outer Portrait (84pt Safari side-column toolbar active)
   - `594x368` — iPhone Duo Outer Landscape (short vertical height!)
   - `385x571` — iPhone Duo Inner Split View (2 side-by-side apps)
   - `669x867` — iPhone Duo Inner Portrait (single tab)
   - `951x585` — iPhone Duo Inner Landscape (single tab — keep central fold seam clear with `gap-6` / `24px+` gutter)
   - `1440x900` — Desktop standard
2. **Forbidden Patterns**:
   - NEVER use `screen.width` or `window.screen.availWidth` (stays `466` on iPhone Duo after unfolding).
   - NEVER use `100vh` (clips bottom CTAs on `368svh` and `580svh`); use `min-h-dvh` and `max-h-[85dvh]`.
   - NEVER allow horizontal page overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
3. **Required Patterns**:
   - Use Tailwind v4 `@container` queries on cards, KPI grids, and batch forms.
   - Switch dense TanStack Tables to stacked **Container Cards** below `640px` (`382px` / `385px`).
   - Enforce minimum `44x44px` touch targets and `inputMode="decimal"` on weight inputs.
   - Apply `env(safe-area-inset-*)` padding on sticky headers, bottom drawers, and QR camera overlays.
