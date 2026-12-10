package com.esycod.platform.search;

import com.esycod.platform.batch.BatchStatus;
import com.esycod.platform.search.GlobalSearchDtos.GlobalSearchResponse;
import com.esycod.platform.search.GlobalSearchDtos.GlobalSearchResultDto;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.Record;
import org.jooq.Table;
import org.jooq.impl.DSL;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * jOOQ-backed cross-entity search repository powering the Cmd+K Global Command Palette.
 * Searches batches, batch_containers, products, and manufacturers using parameterized
 * case-insensitive matching.
 */
@Repository
public class GlobalSearchRepository {

    private static final int DEFAULT_LIMIT = 12;
    private static final int MAX_LIMIT = 30;

    // Table aliases
    private static final Table<Record> B = DSL.table(DSL.name("batches")).as("b");
    private static final Table<Record> P = DSL.table(DSL.name("products")).as("p");
    private static final Table<Record> BC = DSL.table(DSL.name("batch_containers")).as("bc");
    private static final Table<Record> M = DSL.table(DSL.name("manufacturers")).as("m");

    // batches fields
    private static final Field<Long> B_ID = DSL.field(DSL.name("b", "id"), Long.class);
    private static final Field<Long> B_PRODUCT_ID = DSL.field(DSL.name("b", "product_id"), Long.class);
    private static final Field<String> B_BATCH_NO = DSL.field(DSL.name("b", "batch_no"), String.class);
    private static final Field<String> B_CUSTOMER_NAME = DSL.field(DSL.name("b", "customer_name"), String.class);
    private static final Field<String> B_SALEORDER_NO = DSL.field(DSL.name("b", "saleorder_no"), String.class);
    private static final Field<Short> B_STATUS = DSL.field(DSL.name("b", "status"), Short.class);
    private static final Field<OffsetDateTime> B_CREATED_AT = DSL.field(DSL.name("b", "created_at"), OffsetDateTime.class);

    // batch_containers fields
    private static final Field<Long> BC_ID = DSL.field(DSL.name("bc", "id"), Long.class);
    private static final Field<Long> BC_BATCH_ID = DSL.field(DSL.name("bc", "batch_id"), Long.class);
    private static final Field<String> BC_SSCC = DSL.field(DSL.name("bc", "sscc"), String.class);
    private static final Field<String> BC_CONTAINER_NO = DSL.field(DSL.name("bc", "container_no"), String.class);
    private static final Field<String> BC_SEAL_NO = DSL.field(DSL.name("bc", "seal_no"), String.class);
    private static final Field<Boolean> BC_IS_APPROVED = DSL.field(DSL.name("bc", "is_approved"), Boolean.class);
    private static final Field<Boolean> BC_IS_SCRAPPED = DSL.field(DSL.name("bc", "is_scrapped"), Boolean.class);

    // products fields
    private static final Field<Long> P_ID = DSL.field(DSL.name("p", "id"), Long.class);
    private static final Field<String> P_CODE = DSL.field(DSL.name("p", "code"), String.class);
    private static final Field<String> P_NAME = DSL.field(DSL.name("p", "name"), String.class);
    private static final Field<String> P_UPIC = DSL.field(DSL.name("p", "upic"), String.class);
    private static final Field<String> P_CAS_NO = DSL.field(DSL.name("p", "cas_no"), String.class);
    private static final Field<OffsetDateTime> P_APPROVED_ON = DSL.field(DSL.name("p", "approved_on"), OffsetDateTime.class);

    // manufacturers fields
    private static final Field<Long> M_ID = DSL.field(DSL.name("m", "id"), Long.class);
    private static final Field<String> M_NAME = DSL.field(DSL.name("m", "name"), String.class);
    private static final Field<String> M_DRUG_LICENSE_NO = DSL.field(DSL.name("m", "drug_license_no"), String.class);
    private static final Field<Boolean> M_IS_ACTIVE = DSL.field(DSL.name("m", "is_active"), Boolean.class);

    private final DSLContext dsl;

    public GlobalSearchRepository(DSLContext dsl) {
        this.dsl = dsl;
    }

    @Transactional(readOnly = true)
    public GlobalSearchResponse search(String query, int limit) {
        long startNanos = System.nanoTime();
        String trimmed = query != null ? query.trim() : "";
        if (trimmed.isEmpty()) {
            return new GlobalSearchResponse("", 0L, 0, List.of(), List.of(), List.of(), List.of(), List.of());
        }

        int safeLimit = clampLimit(limit);
        int perBucket = Math.min(safeLimit, 8);

        List<GlobalSearchResultDto> batches = searchBatches(trimmed, perBucket);
        List<GlobalSearchResultDto> containers = searchContainers(trimmed, perBucket);
        List<GlobalSearchResultDto> products = searchProducts(trimmed, perBucket);
        List<GlobalSearchResultDto> manufacturers = searchManufacturers(trimmed, perBucket);

        List<GlobalSearchResultDto> merged = mergeBalanced(
                safeLimit,
                List.of(batches, containers, products, manufacturers)
        );
        int totalHits = batches.size() + containers.size() + products.size() + manufacturers.size();
        long queryTimeMs = (System.nanoTime() - startNanos) / 1_000_000L;

        return new GlobalSearchResponse(
                trimmed,
                queryTimeMs,
                totalHits,
                merged,
                batches,
                containers,
                products,
                manufacturers
        );
    }

    private List<GlobalSearchResultDto> searchBatches(String term, int limit) {
        return dsl.select(
                        B_ID,
                        B_BATCH_NO,
                        B_CUSTOMER_NAME,
                        B_SALEORDER_NO,
                        B_STATUS,
                        P_NAME.as("product_name")
                )
                .from(B)
                .join(P).on(B_PRODUCT_ID.eq(P_ID))
                .where(B_BATCH_NO.containsIgnoreCase(term)
                        .or(B_CUSTOMER_NAME.containsIgnoreCase(term))
                        .or(B_SALEORDER_NO.containsIgnoreCase(term)))
                .orderBy(B_CREATED_AT.desc(), B_ID.desc())
                .limit(limit)
                .fetch(rec -> {
                    Long id = rec.get(B_ID);
                    String batchNo = rec.get(B_BATCH_NO);
                    String productName = rec.get("product_name", String.class);
                    String customerName = rec.get(B_CUSTOMER_NAME);
                    String saleorderNo = rec.get(B_SALEORDER_NO);
                    Short statusVal = rec.get(B_STATUS);
                    Integer statusInt = statusVal != null ? statusVal.intValue() : null;
                    String statusLabel = statusVal != null ? BatchStatus.label(statusVal) : "UNKNOWN";

                    StringBuilder subtitle = new StringBuilder();
                    if (productName != null && !productName.isBlank()) {
                        subtitle.append(productName);
                    }
                    if (customerName != null && !customerName.isBlank()) {
                        if (!subtitle.isEmpty()) {
                            subtitle.append(" · ");
                        }
                        subtitle.append(customerName);
                    }
                    if (saleorderNo != null && !saleorderNo.isBlank()) {
                        if (!subtitle.isEmpty()) {
                            subtitle.append(" · SO ");
                        } else {
                            subtitle.append("SO ");
                        }
                        subtitle.append(saleorderNo);
                    }

                    return new GlobalSearchResultDto(
                            "BATCH",
                            id,
                            batchNo,
                            subtitle.toString(),
                            batchNo,
                            statusLabel,
                            statusInt,
                            statusLabel,
                            id,
                            "/batches"
                    );
                });
    }

    private List<GlobalSearchResultDto> searchContainers(String term, int limit) {
        return dsl.select(
                        BC_ID,
                        BC_BATCH_ID,
                        BC_SSCC,
                        BC_CONTAINER_NO,
                        BC_SEAL_NO,
                        BC_IS_APPROVED,
                        BC_IS_SCRAPPED,
                        B_BATCH_NO.as("batch_no"),
                        B_STATUS.as("batch_status")
                )
                .from(BC)
                .join(B).on(BC_BATCH_ID.eq(B_ID))
                .where(BC_SSCC.containsIgnoreCase(term)
                        .or(BC_CONTAINER_NO.containsIgnoreCase(term))
                        .or(BC_SEAL_NO.containsIgnoreCase(term)))
                .orderBy(BC_ID.desc())
                .limit(limit)
                .fetch(rec -> {
                    Long id = rec.get(BC_ID);
                    Long batchId = rec.get(BC_BATCH_ID);
                    String sscc = trimOrEmpty(rec.get(BC_SSCC));
                    String containerNo = rec.get(BC_CONTAINER_NO);
                    String sealNo = rec.get(BC_SEAL_NO);
                    String batchNo = rec.get("batch_no", String.class);
                    Short batchStatusVal = rec.get("batch_status", Short.class);
                    boolean isScrapped = Boolean.TRUE.equals(rec.get(BC_IS_SCRAPPED));
                    boolean isApproved = Boolean.TRUE.equals(rec.get(BC_IS_APPROVED));

                    String statusLabel = isScrapped ? "SCRAPPED" : (isApproved ? "APPROVED" : "PENDING");
                    StringBuilder subtitle = new StringBuilder();
                    if (containerNo != null && !containerNo.isBlank()) {
                        subtitle.append(containerNo);
                    }
                    if (batchNo != null && !batchNo.isBlank()) {
                        if (!subtitle.isEmpty()) {
                            subtitle.append(" · ");
                        }
                        subtitle.append("Batch ").append(batchNo);
                    }
                    if (sealNo != null && !sealNo.isBlank()) {
                        if (!subtitle.isEmpty()) {
                            subtitle.append(" · ");
                        }
                        subtitle.append("Seal ").append(sealNo);
                    }

                    return new GlobalSearchResultDto(
                            "CONTAINER",
                            id,
                            sscc,
                            subtitle.toString(),
                            sscc,
                            statusLabel,
                            batchStatusVal != null ? batchStatusVal.intValue() : null,
                            statusLabel,
                            batchId,
                            "/batches/" + batchId + "/print"
                    );
                });
    }

    private List<GlobalSearchResultDto> searchProducts(String term, int limit) {
        return dsl.select(
                        P_ID,
                        P_CODE,
                        P_NAME,
                        P_UPIC,
                        P_CAS_NO,
                        P_APPROVED_ON
                )
                .from(P)
                .where(P_CODE.containsIgnoreCase(term)
                        .or(P_NAME.containsIgnoreCase(term))
                        .or(P_UPIC.containsIgnoreCase(term))
                        .or(P_CAS_NO.containsIgnoreCase(term)))
                .orderBy(P_NAME.asc(), P_ID.desc())
                .limit(limit)
                .fetch(rec -> {
                    Long id = rec.get(P_ID);
                    String code = rec.get(P_CODE);
                    String name = rec.get(P_NAME);
                    String upic = trimOrEmpty(rec.get(P_UPIC));
                    String casNo = rec.get(P_CAS_NO);
                    boolean approved = rec.get(P_APPROVED_ON) != null;
                    String statusLabel = approved ? "APPROVED" : "DRAFT";

                    StringBuilder subtitle = new StringBuilder();
                    if (code != null && !code.isBlank()) {
                        subtitle.append(code);
                    }
                    if (!upic.isEmpty()) {
                        if (!subtitle.isEmpty()) {
                            subtitle.append(" · ");
                        }
                        subtitle.append("UPIC ").append(upic);
                    }
                    if (casNo != null && !casNo.isBlank()) {
                        if (!subtitle.isEmpty()) {
                            subtitle.append(" · ");
                        }
                        subtitle.append("CAS ").append(casNo);
                    }

                    return new GlobalSearchResultDto(
                            "PRODUCT",
                            id,
                            name,
                            subtitle.toString(),
                            code != null ? code : upic,
                            statusLabel,
                            null,
                            statusLabel,
                            null,
                            "/products"
                    );
                });
    }

    private List<GlobalSearchResultDto> searchManufacturers(String term, int limit) {
        return dsl.select(
                        M_ID,
                        M_NAME,
                        M_DRUG_LICENSE_NO,
                        M_IS_ACTIVE
                )
                .from(M)
                .where(M_NAME.containsIgnoreCase(term)
                        .or(M_DRUG_LICENSE_NO.containsIgnoreCase(term)))
                .orderBy(M_NAME.asc(), M_ID.desc())
                .limit(limit)
                .fetch(rec -> {
                    Long id = rec.get(M_ID);
                    String name = rec.get(M_NAME);
                    String lic = rec.get(M_DRUG_LICENSE_NO);
                    boolean active = Boolean.TRUE.equals(rec.get(M_IS_ACTIVE));
                    String statusLabel = active ? "ACTIVE" : "INACTIVE";

                    return new GlobalSearchResultDto(
                            "MANUFACTURER",
                            id,
                            name,
                            lic != null && !lic.isBlank() ? "Drug Lic " + lic : "GMP Manufacturer",
                            lic != null ? lic : "",
                            statusLabel,
                            null,
                            statusLabel,
                            null,
                            "/manufacturers"
                    );
                });
    }

    private static List<GlobalSearchResultDto> mergeBalanced(
            int maxResults,
            List<List<GlobalSearchResultDto>> buckets
    ) {
        List<GlobalSearchResultDto> merged = new ArrayList<>(maxResults);
        int idx = 0;
        while (merged.size() < maxResults) {
            boolean addedAny = false;
            for (List<GlobalSearchResultDto> bucket : buckets) {
                if (idx < bucket.size() && merged.size() < maxResults) {
                    merged.add(bucket.get(idx));
                    addedAny = true;
                }
            }
            if (!addedAny) {
                break;
            }
            idx++;
        }
        return merged;
    }

    private static int clampLimit(int limit) {
        if (limit <= 0) {
            return DEFAULT_LIMIT;
        }
        return Math.min(limit, MAX_LIMIT);
    }

    private static String trimOrEmpty(String value) {
        return value != null ? value.trim() : "";
    }
}
