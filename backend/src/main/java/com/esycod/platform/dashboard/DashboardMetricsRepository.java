package com.esycod.platform.dashboard;

import com.esycod.platform.batch.BatchStatus;
import com.esycod.platform.security.ElectronicSignatureDto;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.Record;
import org.jooq.Table;
import org.jooq.impl.DSL;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * jOOQ-aggregated Phase 4 Operations Bento Dashboard metrics repository.
 */
@Repository
public class DashboardMetricsRepository {

    private static final int PENDING_QA_LIMIT = 5;
    private static final int RECENT_SIGNATURES_LIMIT = 6;

    // Tables
    private static final Table<Record> BATCHES = DSL.table(DSL.name("batches"));
    private static final Table<Record> B = DSL.table(DSL.name("batches")).as("b");
    private static final Table<Record> P = DSL.table(DSL.name("products")).as("p");
    private static final Table<Record> BATCH_CONTAINERS = DSL.table(DSL.name("batch_containers"));
    private static final Table<Record> CHECKLISTS = DSL.table(DSL.name("checklists"));
    private static final Table<Record> AUDIT_EVENTS = DSL.table(DSL.name("audit_events"));
    private static final Table<Record> PRINT_EVENTS = DSL.table(DSL.name("print_events"));
    private static final Table<Record> QR_VERIFICATIONS = DSL.table(DSL.name("qr_verifications"));
    private static final Table<Record> ELECTRONIC_SIGNATURES = DSL.table(DSL.name("electronic_signatures"));

    // Batch fields
    private static final Field<Short> BATCH_STATUS = DSL.field(DSL.name("status"), Short.class);
    private static final Field<Long> B_ID = DSL.field(DSL.name("b", "id"), Long.class);
    private static final Field<Long> B_PRODUCT_ID = DSL.field(DSL.name("b", "product_id"), Long.class);
    private static final Field<String> B_BATCH_NO = DSL.field(DSL.name("b", "batch_no"), String.class);
    private static final Field<BigDecimal> B_BATCH_SIZE = DSL.field(DSL.name("b", "batch_size"), BigDecimal.class);
    private static final Field<String> B_CUSTOMER_NAME = DSL.field(DSL.name("b", "customer_name"), String.class);
    private static final Field<Short> B_STATUS = DSL.field(DSL.name("b", "status"), Short.class);
    private static final Field<OffsetDateTime> B_CREATED_AT = DSL.field(DSL.name("b", "created_at"), OffsetDateTime.class);

    // Product fields
    private static final Field<Long> P_ID = DSL.field(DSL.name("p", "id"), Long.class);
    private static final Field<String> P_CODE = DSL.field(DSL.name("p", "code"), String.class);
    private static final Field<String> P_NAME = DSL.field(DSL.name("p", "name"), String.class);

    // Container foreign key
    private static final Field<Long> BC_BATCH_ID = DSL.field(DSL.name("batch_id"), Long.class);

    // Checklist field
    private static final Field<Boolean> CL_IS_ACTIVE = DSL.field(DSL.name("is_active"), Boolean.class);

    // Audit / Print / Verification fields
    private static final Field<OffsetDateTime> AE_CREATED_AT = DSL.field(DSL.name("created_at"), OffsetDateTime.class);
    private static final Field<Boolean> PE_IS_REPRINT = DSL.field(DSL.name("is_reprint"), Boolean.class);
    private static final Field<OffsetDateTime> QR_VERIFIED_AT = DSL.field(DSL.name("verified_at"), OffsetDateTime.class);
    private static final Field<String> QR_MATCH_STATUS = DSL.field(DSL.name("match_status"), String.class);

    // Electronic signature fields
    private static final Field<Long> ES_ID = DSL.field(DSL.name("id"), Long.class);
    private static final Field<Long> ES_USER_ID = DSL.field(DSL.name("user_id"), Long.class);
    private static final Field<String> ES_ACTOR_EMAIL_TEXT = DSL.field("actor_email::text", String.class);
    private static final Field<String> ES_ACTOR_NAME = DSL.field(DSL.name("actor_name"), String.class);
    private static final Field<String> ES_ENTITY_TYPE = DSL.field(DSL.name("entity_type"), String.class);
    private static final Field<Long> ES_ENTITY_ID = DSL.field(DSL.name("entity_id"), Long.class);
    private static final Field<String> ES_ACTION_TYPE = DSL.field(DSL.name("action_type"), String.class);
    private static final Field<String> ES_MEANING = DSL.field(DSL.name("meaning"), String.class);
    private static final Field<String> ES_REASON = DSL.field(DSL.name("reason"), String.class);
    private static final Field<String> ES_RECORD_SHA256 = DSL.field(DSL.name("record_sha256"), String.class);
    private static final Field<String> ES_IP_HOST = DSL.field("host(ip_address)", String.class);
    private static final Field<String> ES_USER_AGENT = DSL.field(DSL.name("user_agent"), String.class);
    private static final Field<OffsetDateTime> ES_SIGNED_AT = DSL.field(DSL.name("signed_at"), OffsetDateTime.class);

    private final DSLContext dsl;

    public DashboardMetricsRepository(DSLContext dsl) {
        this.dsl = dsl;
    }

    @Transactional(readOnly = true)
    public DashboardMetricsSnapshot loadMetrics() {
        OffsetDateTime since24h = OffsetDateTime.now(ZoneOffset.UTC).minusHours(24);

        long manufacturers = countTable("manufacturers");
        long categories = countTable("categories");
        long productTypes = countTable("product_types");
        long uoms = countTable("uoms");
        long products = countTable("products");
        long users = countTable("users");
        long totalBatches = countTable("batches");

        long batchesForProduction = countBatchesByStatus(BatchStatus.FOR_PRODUCTION);
        long batchesForQa = countBatchesByStatus(BatchStatus.FOR_QA);
        long batchesApproved = countBatchesByStatus(BatchStatus.APPROVED);
        long batchesVerified = countBatchesByStatus(BatchStatus.VERIFIED);
        long batchesScrapped = countBatchesByStatus(BatchStatus.SCRAPPED);

        long activeChecklists = zeroIfNull(
                dsl.selectCount()
                        .from(CHECKLISTS)
                        .where(CL_IS_ACTIVE.isTrue())
                        .fetchOne(0, Long.class)
        );

        long totalAuditEvents = countTable("audit_events");
        long auditEventsLast24h = zeroIfNull(
                dsl.selectCount()
                        .from(AUDIT_EVENTS)
                        .where(AE_CREATED_AT.ge(since24h))
                        .fetchOne(0, Long.class)
        );

        long totalPrintEvents = countTable("print_events");
        long reprintEvents = zeroIfNull(
                dsl.selectCount()
                        .from(PRINT_EVENTS)
                        .where(PE_IS_REPRINT.isTrue())
                        .fetchOne(0, Long.class)
        );

        long verificationsLast24h = zeroIfNull(
                dsl.selectCount()
                        .from(QR_VERIFICATIONS)
                        .where(QR_VERIFIED_AT.ge(since24h))
                        .fetchOne(0, Long.class)
        );
        long totalMatchedVerifications = zeroIfNull(
                dsl.selectCount()
                        .from(QR_VERIFICATIONS)
                        .where(QR_MATCH_STATUS.eq("MATCHED"))
                        .fetchOne(0, Long.class)
        );
        long totalFailedVerifications = zeroIfNull(
                dsl.selectCount()
                        .from(QR_VERIFICATIONS)
                        .where(QR_MATCH_STATUS.ne("MATCHED"))
                        .fetchOne(0, Long.class)
        );

        long totalElectronicSignatures = countTable("electronic_signatures");

        List<PendingQaBatchDto> pendingQaQueue = loadPendingQaQueue();
        List<ElectronicSignatureDto> recentSignatures = loadRecentSignatures();

        return new DashboardMetricsSnapshot(
                manufacturers,
                categories,
                productTypes,
                uoms,
                products,
                users,
                totalBatches,
                batchesForProduction,
                batchesForQa,
                batchesApproved,
                batchesVerified,
                batchesScrapped,
                activeChecklists,
                totalAuditEvents,
                auditEventsLast24h,
                totalPrintEvents,
                reprintEvents,
                verificationsLast24h,
                totalMatchedVerifications,
                totalFailedVerifications,
                totalElectronicSignatures,
                pendingQaQueue,
                recentSignatures
        );
    }

    private long countTable(String tableName) {
        return zeroIfNull(
                dsl.selectCount()
                        .from(DSL.table(DSL.name(tableName)))
                        .fetchOne(0, Long.class)
        );
    }

    private long countBatchesByStatus(short status) {
        return zeroIfNull(
                dsl.selectCount()
                        .from(BATCHES)
                        .where(BATCH_STATUS.eq(status))
                        .fetchOne(0, Long.class)
        );
    }

    private List<PendingQaBatchDto> loadPendingQaQueue() {
        Field<Integer> containerCountField = DSL.field(
                DSL.selectCount()
                        .from(BATCH_CONTAINERS)
                        .where(BC_BATCH_ID.eq(B_ID))
        ).as("container_count");

        return dsl.select(
                        B_ID,
                        B_BATCH_NO,
                        B_PRODUCT_ID,
                        P_CODE.as("product_code"),
                        P_NAME.as("product_name"),
                        B_BATCH_SIZE,
                        containerCountField,
                        B_CUSTOMER_NAME,
                        B_CREATED_AT
                )
                .from(B)
                .join(P).on(B_PRODUCT_ID.eq(P_ID))
                .where(B_STATUS.eq(BatchStatus.FOR_QA))
                .orderBy(B_CREATED_AT.desc(), B_ID.desc())
                .limit(PENDING_QA_LIMIT)
                .fetch(rec -> {
                    OffsetDateTime createdOdt = rec.get(B_CREATED_AT);
                    Integer count = rec.get("container_count", Integer.class);
                    return new PendingQaBatchDto(
                            rec.get(B_ID),
                            rec.get(B_BATCH_NO),
                            rec.get(B_PRODUCT_ID),
                            rec.get("product_code", String.class),
                            rec.get("product_name", String.class),
                            rec.get(B_BATCH_SIZE),
                            count != null ? count : 0,
                            rec.get(B_CUSTOMER_NAME),
                            createdOdt != null ? createdOdt.toInstant() : null
                    );
                });
    }

    private List<ElectronicSignatureDto> loadRecentSignatures() {
        return dsl.select(
                        ES_ID,
                        ES_USER_ID,
                        ES_ACTOR_EMAIL_TEXT.as("actor_email"),
                        ES_ACTOR_NAME,
                        ES_ENTITY_TYPE,
                        ES_ENTITY_ID,
                        ES_ACTION_TYPE,
                        ES_MEANING,
                        ES_REASON,
                        ES_RECORD_SHA256,
                        ES_IP_HOST.as("ip_address"),
                        ES_USER_AGENT,
                        ES_SIGNED_AT
                )
                .from(ELECTRONIC_SIGNATURES)
                .orderBy(ES_SIGNED_AT.desc(), ES_ID.desc())
                .limit(RECENT_SIGNATURES_LIMIT)
                .fetch(rec -> {
                    OffsetDateTime signedOdt = rec.get(ES_SIGNED_AT);
                    String sha = rec.get(ES_RECORD_SHA256);
                    return new ElectronicSignatureDto(
                            rec.get(ES_ID),
                            rec.get(ES_USER_ID),
                            rec.get("actor_email", String.class),
                            rec.get(ES_ACTOR_NAME),
                            rec.get(ES_ENTITY_TYPE),
                            rec.get(ES_ENTITY_ID),
                            rec.get(ES_ACTION_TYPE),
                            rec.get(ES_MEANING),
                            rec.get(ES_REASON),
                            sha != null ? sha.trim() : null,
                            rec.get("ip_address", String.class),
                            rec.get(ES_USER_AGENT),
                            signedOdt != null ? signedOdt.toInstant() : null
                    );
                });
    }

    private static long zeroIfNull(Long value) {
        return value != null ? value : 0L;
    }

    public record PendingQaBatchDto(
            Long id,
            String batchNo,
            Long productId,
            String productCode,
            String productName,
            BigDecimal batchSize,
            int containerCount,
            String customerName,
            Instant createdAt
    ) {
    }

    public record DashboardMetricsSnapshot(
            long manufacturers,
            long categories,
            long productTypes,
            long uoms,
            long products,
            long users,
            long totalBatches,
            long batchesForProduction,
            long batchesForQa,
            long batchesApproved,
            long batchesVerified,
            long batchesScrapped,
            long activeChecklists,
            long totalAuditEvents,
            long auditEventsLast24h,
            long totalPrintEvents,
            long reprintEvents,
            long verificationsLast24h,
            long totalMatchedVerifications,
            long totalFailedVerifications,
            long totalElectronicSignatures,
            List<PendingQaBatchDto> pendingQaQueue,
            List<ElectronicSignatureDto> recentSignatures
    ) {
    }
}
