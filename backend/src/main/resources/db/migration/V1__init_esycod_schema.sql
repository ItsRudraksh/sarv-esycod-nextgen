-- ============================================================================
-- ESYCOD NextGen — Flyway Migration V1: Core Pharma Schema & 21 CFR Part 11
-- Target Engine: PostgreSQL 18+ (UTC Timestamps, pgcrypto, citext)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- ----------------------------------------------------------------------------
-- 1. Organization & 2-Layer RBAC (Manufacturers, Departments, Groups, Users)
-- ----------------------------------------------------------------------------
CREATE TABLE manufacturers (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name                VARCHAR(200) NOT NULL,
    drug_license_no     VARCHAR(100) NOT NULL,
    gst_no              VARCHAR(32),
    gs1_company_prefix  VARCHAR(32),
    label_format_no     VARCHAR(64) NOT NULL DEFAULT 'Format No: F/QA/058/02-02',
    packing_format_no   VARCHAR(64),
    checklist_format_no VARCHAR(64),
    address             TEXT NOT NULL,
    contact_no          VARCHAR(50),
    email               CITEXT,
    website             VARCHAR(255),
    remarks             TEXT,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_by          BIGINT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by          BIGINT,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version             BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE departments (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        VARCHAR(32) NOT NULL UNIQUE,
    name        VARCHAR(100) NOT NULL UNIQUE,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version     BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE user_groups (
    id          SMALLINT PRIMARY KEY, -- 1=ADMIN, 2=MANAGER, 3=EMPLOYEE, 4=VIEW_ONLY
    code        VARCHAR(32) NOT NULL UNIQUE,
    name        VARCHAR(64) NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE users (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email                 CITEXT NOT NULL UNIQUE,
    display_name          VARCHAR(150) NOT NULL,
    password_hash         VARCHAR(255) NOT NULL, -- Argon2id
    group_id              SMALLINT NOT NULL REFERENCES user_groups(id),
    department_id         BIGINT NOT NULL REFERENCES departments(id),
    -- Layer 2 Capability Flags (preserving & hardening legacy ESYCOD)
    can_approve_product   BOOLEAN NOT NULL DEFAULT FALSE,
    can_approve_customer  BOOLEAN NOT NULL DEFAULT FALSE,
    can_add_checklist     BOOLEAN NOT NULL DEFAULT FALSE,
    can_print_packing     BOOLEAN NOT NULL DEFAULT FALSE,
    can_print_label       BOOLEAN NOT NULL DEFAULT FALSE,
    can_approve_coa       BOOLEAN NOT NULL DEFAULT FALSE,
    -- Lifecycle & 21 CFR Part 11 Lockout Controls
    is_active             BOOLEAN NOT NULL DEFAULT TRUE,
    expire_on             TIMESTAMPTZ,
    failed_login_attempts SMALLINT NOT NULL DEFAULT 0,
    locked_until          TIMESTAMPTZ,
    must_change_password  BOOLEAN NOT NULL DEFAULT FALSE,
    password_changed_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at         TIMESTAMPTZ,
    created_by            BIGINT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by            BIGINT,
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version               BIGINT NOT NULL DEFAULT 0
);

-- ----------------------------------------------------------------------------
-- 2. Master Data (Categories, Types, UOMs, Products)
-- ----------------------------------------------------------------------------
CREATE TABLE categories (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(150) NOT NULL UNIQUE,
    remarks     TEXT,
    approved_by BIGINT REFERENCES users(id),
    approved_on TIMESTAMPTZ,
    created_by  BIGINT REFERENCES users(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by  BIGINT REFERENCES users(id),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version     BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE product_types (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(150) NOT NULL,
    brand_name  VARCHAR(150),
    remarks     TEXT,
    created_by  BIGINT REFERENCES users(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by  BIGINT REFERENCES users(id),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version     BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_product_types_name_brand UNIQUE (name, brand_name)
);

CREATE TABLE uoms (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        VARCHAR(16) NOT NULL UNIQUE, -- BAG, CTN, GMS, KGS, NOS
    description VARCHAR(150),
    remarks     TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_by  BIGINT REFERENCES users(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by  BIGINT REFERENCES users(id),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version     BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE products (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code            VARCHAR(64) NOT NULL UNIQUE,
    name            VARCHAR(255) NOT NULL, -- Plain text only (no HTML/XSS)
    type_id         BIGINT NOT NULL REFERENCES product_types(id),
    category_id     BIGINT NOT NULL REFERENCES categories(id),
    uom_id          BIGINT NOT NULL REFERENCES uoms(id),
    manufacturer_id BIGINT NOT NULL REFERENCES manufacturers(id),
    upic            CHAR(19) NOT NULL UNIQUE, -- Legacy gtin e.g. AAICS6960Q01QX93N95
    cas_no          VARCHAR(64),
    ndc_no          VARCHAR(64),
    drug_lic_no     VARCHAR(100),
    market          VARCHAR(100),
    revision_no     VARCHAR(32),
    storage         TEXT NOT NULL,
    remarks         TEXT,
    approved_by     BIGINT REFERENCES users(id),
    approved_on     TIMESTAMPTZ,
    created_by      BIGINT REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by      BIGINT REFERENCES users(id),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version         BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT chk_products_upic_format CHECK (upic ~ '^[A-Z0-9]{19}$')
);

CREATE INDEX idx_products_name ON products (name);
CREATE INDEX idx_products_upic ON products (upic);

-- ----------------------------------------------------------------------------
-- 3. Batches & Container Details (5-State Workflow)
-- ----------------------------------------------------------------------------
CREATE TABLE batches (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id          BIGINT NOT NULL REFERENCES products(id),
    batch_no            VARCHAR(100) NOT NULL UNIQUE,
    is_lot              BOOLEAN NOT NULL DEFAULT FALSE,
    mfg_date            DATE NOT NULL,
    expiry_date         DATE,
    retest_date         DATE,
    batch_size          NUMERIC(12, 4) NOT NULL CHECK (batch_size > 0),
    balance_no          VARCHAR(64),
    least_count         NUMERIC(10, 4),
    uom_precision       SMALLINT NOT NULL DEFAULT 3 CHECK (uom_precision BETWEEN 1 AND 4),
    controlled_room     BOOLEAN NOT NULL DEFAULT FALSE,
    storage_condition   TEXT,
    saleorder_no        VARCHAR(100),
    customer_name       VARCHAR(200),
    total_dispatch_qty  NUMERIC(12, 4),
    specimen_copy       BOOLEAN NOT NULL DEFAULT FALSE,
    label_copy          INTEGER NOT NULL DEFAULT 1 CHECK (label_copy >= 1),
    outer_label         BOOLEAN NOT NULL DEFAULT FALSE,
    -- 1=FOR_PRODUCTION, 2=FOR_QA, 3=APPROVED, 4=VERIFIED, 5=SCRAPPED
    status              SMALLINT NOT NULL DEFAULT 1 CHECK (status BETWEEN 1 AND 5),
    remarks             TEXT,
    prod_approved_by    BIGINT REFERENCES users(id),
    prod_approved_at    TIMESTAMPTZ,
    qa_approved_by      BIGINT REFERENCES users(id),
    qa_approved_at      TIMESTAMPTZ,
    verified_by         BIGINT REFERENCES users(id),
    verified_at         TIMESTAMPTZ,
    scrapped_by         BIGINT REFERENCES users(id),
    scrapped_at         TIMESTAMPTZ,
    scrap_reason        TEXT,
    created_by          BIGINT REFERENCES users(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by          BIGINT REFERENCES users(id),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version             BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_batches_status_created ON batches (status, created_at DESC);
CREATE INDEX idx_batches_product ON batches (product_id);

CREATE TABLE batch_containers (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id            BIGINT NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
    -- 1=Stainless Steel, 2=HDPE, 3=LDPE, 4=Sample Pouch, 5=Corrugated Box, 6=Aluminium Canister
    container_type      SMALLINT NOT NULL CHECK (container_type BETWEEN 1 AND 6),
    seal_no             VARCHAR(100),
    uom_id              BIGINT NOT NULL REFERENCES uoms(id),
    container_no        VARCHAR(64) NOT NULL,
    container_size      VARCHAR(64),
    container_ar_no     VARCHAR(100),
    tare_weight         NUMERIC(12, 4) NOT NULL CHECK (tare_weight >= 0),
    gross_weight        NUMERIC(12, 4) NOT NULL CHECK (gross_weight >= tare_weight),
    net_weight          NUMERIC(12, 4) NOT NULL CHECK (net_weight >= 0),
    gross_weight_qa     NUMERIC(12, 4) CHECK (gross_weight_qa IS NULL OR gross_weight_qa >= tare_weight),
    inner_bag           VARCHAR(64),
    middle_bag          VARCHAR(64),
    outer_bag           VARCHAR(64),
    sscc                CHAR(19) NOT NULL UNIQUE, -- e.g. AAICS6960Q018KYG0YK
    qr_signature_b64url VARCHAR(128),             -- Ed25519 signature over canonical 14-field payload
    qr_key_id           VARCHAR(32),
    is_approved         BOOLEAN NOT NULL DEFAULT FALSE,
    is_scrapped         BOOLEAN NOT NULL DEFAULT FALSE,
    scrap_reason        TEXT,
    created_by          BIGINT REFERENCES users(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by          BIGINT REFERENCES users(id),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version             BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT chk_containers_sscc_format CHECK (sscc ~ '^[A-Z0-9]{19}$'),
    CONSTRAINT uq_batch_container_no UNIQUE (batch_id, container_no)
);

CREATE INDEX idx_containers_batch ON batch_containers (batch_id);
CREATE INDEX idx_containers_sscc ON batch_containers (sscc);

-- ----------------------------------------------------------------------------
-- 4. QA Checklists
-- ----------------------------------------------------------------------------
CREATE TABLE checklists (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(200) NOT NULL UNIQUE,
    description TEXT,
    input_type  VARCHAR(32) NOT NULL CHECK (input_type IN ('YES_NO_NA', 'DROPDOWN', 'MULTI_CHOICE')),
    options     JSONB,
    remarks     TEXT,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_by  BIGINT REFERENCES users(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by  BIGINT REFERENCES users(id),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version     BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE batch_checklists (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id     BIGINT NOT NULL REFERENCES batches(id) ON DELETE RESTRICT,
    checklist_id BIGINT NOT NULL REFERENCES checklists(id),
    result       JSONB NOT NULL,
    remarks      TEXT,
    approved_by  BIGINT REFERENCES users(id),
    approved_at  TIMESTAMPTZ,
    created_by   BIGINT REFERENCES users(id),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version      BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_batch_checklist UNIQUE (batch_id, checklist_id)
);

-- ----------------------------------------------------------------------------
-- 5. 21 CFR Part 11 Compliance Tables (Immutable E-Signatures, Print, QR, Audit)
-- ----------------------------------------------------------------------------
CREATE TABLE electronic_signatures (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES users(id),
    actor_email   CITEXT NOT NULL,
    actor_name    VARCHAR(150) NOT NULL,
    entity_type   VARCHAR(64) NOT NULL,
    entity_id     BIGINT NOT NULL,
    action_type   VARCHAR(64) NOT NULL, -- PROD_APPROVAL, QA_APPROVAL, SCRAP, REPRINT, PRODUCT_APPROVAL
    meaning       VARCHAR(255) NOT NULL,
    reason        TEXT,
    record_sha256 CHAR(64) NOT NULL,
    ip_address    INET NOT NULL,
    user_agent    TEXT,
    signed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_esig_entity ON electronic_signatures (entity_type, entity_id, signed_at DESC);

CREATE TABLE print_events (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id        BIGINT NOT NULL REFERENCES batches(id),
    print_type      VARCHAR(32) NOT NULL CHECK (print_type IN ('LABEL_PDF', 'LABEL_ZPL', 'PACKING_SLIP')),
    copy_number     INTEGER NOT NULL CHECK (copy_number >= 1),
    is_reprint      BOOLEAN NOT NULL DEFAULT FALSE,
    reprint_reason  TEXT,
    esig_id         BIGINT REFERENCES electronic_signatures(id),
    printed_by      BIGINT NOT NULL REFERENCES users(id),
    ip_address      INET NOT NULL,
    printed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_print_events_batch ON print_events (batch_id, printed_at DESC);

CREATE TABLE qr_verifications (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    batch_id         BIGINT NOT NULL REFERENCES batches(id),
    container_id     BIGINT NOT NULL REFERENCES batch_containers(id),
    scanned_sscc     CHAR(19) NOT NULL,
    scanned_upic     CHAR(19) NOT NULL,
    scanned_batch_no VARCHAR(100) NOT NULL,
    signature_valid  BOOLEAN NOT NULL,
    match_status     VARCHAR(32) NOT NULL CHECK (match_status IN ('MATCHED', 'MISMATCH', 'INVALID_SIGNATURE')),
    proof_webp_path  VARCHAR(500),
    proof_sha256     CHAR(64),
    verified_by      BIGINT NOT NULL REFERENCES users(id),
    ip_address       INET NOT NULL,
    verified_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_qr_verifications_batch ON qr_verifications (batch_id, verified_at DESC);

CREATE TABLE audit_events (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_user_id BIGINT REFERENCES users(id),
    actor_email   CITEXT NOT NULL,
    actor_name    VARCHAR(150) NOT NULL,
    entity_type   VARCHAR(64) NOT NULL,
    entity_id     VARCHAR(64) NOT NULL,
    action        VARCHAR(64) NOT NULL,
    before_state  JSONB,
    after_state   JSONB,
    ip_address    INET,
    user_agent    TEXT,
    request_id    UUID,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_entity ON audit_events (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_created_brin ON audit_events USING BRIN (created_at);

-- Database-level immutability guard (21 CFR Part 11 / ALCOA+)
CREATE OR REPLACE FUNCTION prevent_compliance_mutation() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Records in % are immutable under 21 CFR Part 11 compliance.', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_events_immutable
    BEFORE UPDATE OR DELETE ON audit_events
    FOR EACH ROW EXECUTE FUNCTION prevent_compliance_mutation();

CREATE TRIGGER trg_esig_immutable
    BEFORE UPDATE OR DELETE ON electronic_signatures
    FOR EACH ROW EXECUTE FUNCTION prevent_compliance_mutation();

CREATE TRIGGER trg_print_events_immutable
    BEFORE UPDATE OR DELETE ON print_events
    FOR EACH ROW EXECUTE FUNCTION prevent_compliance_mutation();

-- ----------------------------------------------------------------------------
-- 6. Reference Seed Data (M/s Sarv Biolabs Private Limited)
-- ----------------------------------------------------------------------------
INSERT INTO user_groups (id, code, name, description) VALUES
    (1, 'ADMIN',     'Admin',     'Full system administration and RBAC management'),
    (2, 'MANAGER',   'Manager',   'Department manager with approval capabilities'),
    (3, 'EMPLOYEE',  'Employee',  'Standard production/QA operator'),
    (4, 'VIEW_ONLY', 'View Only', 'Read-only access for dispatch and auditors');

INSERT INTO departments (code, name) VALUES
    ('QUALITY',    'Quality'),
    ('STORE',      'Store'),
    ('PRODUCTION', 'Production'),
    ('DISPATCH',   'Dispatch'),
    ('IT_SUPPORT', 'IT Support');

INSERT INTO uoms (code, description, is_active) VALUES
    ('BAG', 'Bags',       TRUE),
    ('CTN', 'Cartons',    TRUE),
    ('GMS', 'Grams',      TRUE),
    ('KGS', 'Kilograms',  TRUE),
    ('NOS', 'Numbers',    TRUE);

INSERT INTO manufacturers (
    name, drug_license_no, gst_no, gs1_company_prefix,
    label_format_no, address
) VALUES (
    'M/s Sarv Biolabs Private Limited',
    'S-MNB/08/07',
    '02AAICS6960Q1ZQ',
    'AAICS6960Q',
    'Format No: F/QA/058/02-02',
    'Plot No. 2, Trilokpur Road, Kala Amb, District Sirmour, Himachal Pradesh, India - 173030'
);
