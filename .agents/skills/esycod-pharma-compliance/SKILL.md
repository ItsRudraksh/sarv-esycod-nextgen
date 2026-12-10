---
name: esycod-pharma-compliance
description: Enforces ESYCOD pharmaceutical batch workflow, 2-layer RBAC, 14-field Ed25519 QR schema, decimal weight precision, and 21 CFR Part 11 / EU Annex 11 audit and e-signature rules.
---

# ESYCOD Pharma Compliance Guardrails

Apply these checks whenever creating or modifying backend endpoints, database migrations, or frontend forms/actions in ESYCOD NextGen:

1. **5-State Batch Workflow Integrity**:
   - Allowed transitions: `1 (FOR_PRODUCTION) -> 2 (FOR_QA) -> 3 (APPROVED) -> 4 (VERIFIED)`.
   - Any state `1..4` may transition to `5 (SCRAPPED)` only with a mandatory non-empty `scrap_reason` and electronic signature.
   - Once `3 (APPROVED)` or higher, production weights and container counts are locked.
2. **2-Layer RBAC + Expiry**:
   - Always check Layer 1 Group (`ADMIN`, `MANAGER`, `EMPLOYEE`, `VIEW_ONLY`) AND Layer 2 capability (`can_approve_product`, `can_add_checklist`, `can_print_packing`, `can_print_label`, `can_approve_customer`, `can_approve_coa`) AND `is_active = true` AND `(expire_on IS NULL OR expire_on > NOW())`.
3. **Dual-Component Electronic Signatures**:
   - Production Approval, QA Approval, Scrap, and Label Reprints require password re-authentication + explicit `meaning`/`reason`, persisted atomically to `electronic_signatures` with the SHA-256 hash of the canonical record payload.
4. **Immutable Audit Trail (ALCOA+)**:
   - Every mutation must insert an `audit_events` row containing `actor_user_id`, `before_state` JSONB, `after_state` JSONB, `ip_address`, and UTC timestamp.
   - Never trigger print audits on HTTP `GET` — always `POST /api/v1/batches/{id}/print-events`.
5. **14-Field + Ed25519 Signed QR Payload**:
   - Preserve all 14 legacy fields (`UPIC`, `API`, `BRAND`, `MFG`, `ADD`, `BATCH`, `SIZE`, `MFG_DATE`, `EXP_DATE`, `SSCC`, `LICENCE`, `STORAGE`, `GROSS_WEIGHT`, `NET_WEIGHT`) plus `VER=2` and `SIG` (Ed25519 base64url).
6. **Dynamic UOM Weight Precision**:
   - Store weights as `NUMERIC(12,4)` in PostgreSQL and format/validate dynamically to `batch.uom_precision` (`1..4`). Never hardcode precision to 3.
