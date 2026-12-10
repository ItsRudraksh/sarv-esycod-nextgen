-- =============================================================================
-- ESYCOD NextGen — Phase 6 Flyway Migration
-- 1. Spring Session JDBC tables (PostgreSQL persistent HTTP sessions)
-- 2. Complete 45-code ISO UOM seed (5 Active + 40 Inactive matching PDF §3.1/§9.2)
-- =============================================================================

CREATE TABLE IF NOT EXISTS SPRING_SESSION (
    PRIMARY_ID            CHAR(36) NOT NULL,
    SESSION_ID            CHAR(36) NOT NULL,
    CREATION_TIME         BIGINT NOT NULL,
    LAST_ACCESS_TIME      BIGINT NOT NULL,
    MAX_INACTIVE_INTERVAL INT NOT NULL,
    EXPIRY_TIME           BIGINT NOT NULL,
    PRINCIPAL_NAME        VARCHAR(100),
    CONSTRAINT SPRING_SESSION_PK PRIMARY KEY (PRIMARY_ID)
);

CREATE UNIQUE INDEX IF NOT EXISTS SPRING_SESSION_IX1 ON SPRING_SESSION (SESSION_ID);
CREATE INDEX IF NOT EXISTS SPRING_SESSION_IX2 ON SPRING_SESSION (EXPIRY_TIME);
CREATE INDEX IF NOT EXISTS SPRING_SESSION_IX3 ON SPRING_SESSION (PRINCIPAL_NAME);

CREATE TABLE IF NOT EXISTS SPRING_SESSION_ATTRIBUTES (
    SESSION_PRIMARY_ID CHAR(36) NOT NULL,
    ATTRIBUTE_NAME     VARCHAR(200) NOT NULL,
    ATTRIBUTE_BYTES    BYTEA NOT NULL,
    CONSTRAINT SPRING_SESSION_ATTRIBUTES_PK PRIMARY KEY (SESSION_PRIMARY_ID, ATTRIBUTE_NAME),
    CONSTRAINT SPRING_SESSION_ATTRIBUTES_FK FOREIGN KEY (SESSION_PRIMARY_ID)
        REFERENCES SPRING_SESSION(PRIMARY_ID) ON DELETE CASCADE
);

-- Seed remaining 40 standard ISO UOM codes (inactive by default; 5 active already in V1)
INSERT INTO uoms (code, description, is_active) VALUES
    ('BAL', 'Bales',                FALSE),
    ('BDL', 'Bundles',              FALSE),
    ('BKL', 'Buckles',              FALSE),
    ('BOU', 'Billion of Units',     FALSE),
    ('BOX', 'Boxes',                FALSE),
    ('BTL', 'Bottles',              FALSE),
    ('BUN', 'Bunches',              FALSE),
    ('CAN', 'Cans',                 FALSE),
    ('CBM', 'Cubic Meters',         FALSE),
    ('CCM', 'Cubic Centimeters',    FALSE),
    ('CMS', 'Centimeters',          FALSE),
    ('DOZ', 'Dozens',               FALSE),
    ('DRM', 'Drums',                FALSE),
    ('GGK', 'Great Gross',          FALSE),
    ('GRS', 'Gross',                FALSE),
    ('GYD', 'Gross Yards',          FALSE),
    ('KLR', 'Kiloliters',           FALSE),
    ('KME', 'Kilometers',           FALSE),
    ('LTR', 'Liters',               FALSE),
    ('MGS', 'Milligrams',           FALSE),
    ('MLT', 'Milliliters',          FALSE),
    ('MTR', 'Meters',               FALSE),
    ('MTS', 'Metric Tons',          FALSE),
    ('OTH', 'Others',               FALSE),
    ('PAC', 'Packs',                FALSE),
    ('PCS', 'Pieces',               FALSE),
    ('PRS', 'Pairs',                FALSE),
    ('QTL', 'Quintals',             FALSE),
    ('ROL', 'Rolls',                FALSE),
    ('SET', 'Sets',                 FALSE),
    ('SQF', 'Square Feet',          FALSE),
    ('SQM', 'Square Meters',        FALSE),
    ('SQY', 'Square Yards',         FALSE),
    ('TBS', 'Tablets',              FALSE),
    ('TGM', 'Ten Gross',            FALSE),
    ('THD', 'Thousands',            FALSE),
    ('TON', 'Tonnes',               FALSE),
    ('TUB', 'Tubes',                FALSE),
    ('UGS', 'US Gallons',           FALSE),
    ('UNT', 'Units',                FALSE)
ON CONFLICT (code) DO NOTHING;
