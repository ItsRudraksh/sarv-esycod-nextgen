package com.esycod.platform.audit;

import com.esycod.platform.audit.AuditExplorerDtos.AuditActorOption;
import com.esycod.platform.audit.AuditExplorerDtos.AuditDiffEntry;
import com.esycod.platform.audit.AuditExplorerDtos.AuditEventDetailDto;
import com.esycod.platform.audit.AuditExplorerDtos.AuditEventSummaryDto;
import com.esycod.platform.audit.AuditExplorerDtos.AuditFilterOptionsDto;
import com.esycod.platform.audit.AuditExplorerDtos.AuditPageResponse;
import com.esycod.platform.security.ElectronicSignatureDto;
import java.io.PrintWriter;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.Record;
import org.jooq.Table;
import org.jooq.impl.DSL;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * jOOQ-backed read-only repository for 21 CFR Part 11 immutable audit_events
 * and related electronic_signatures. Uses untyped DSL.table/field/name to execute
 * native PostgreSQL SQL without requiring live-DB jOOQ codegen at build time.
 */
@Repository
public class AuditQueryRepository {

    private static final int DEFAULT_LIMIT = 50;
    private static final int MAX_LIMIT = 200;
    private static final int DEFAULT_EXPORT_MAX_ROWS = 10_000;
    private static final int MAX_EXPORT_ROWS = 100_000;
    private static final int STREAM_FETCH_SIZE = 500;

    // audit_events table & fields
    private static final Table<Record> AUDIT_EVENTS = DSL.table(DSL.name("audit_events"));
    private static final Field<Long> AE_ID = DSL.field(DSL.name("id"), Long.class);
    private static final Field<Long> AE_ACTOR_USER_ID = DSL.field(DSL.name("actor_user_id"), Long.class);
    private static final Field<String> AE_ACTOR_EMAIL_TEXT = DSL.field("actor_email::text", String.class);
    private static final Field<String> AE_ACTOR_NAME = DSL.field(DSL.name("actor_name"), String.class);
    private static final Field<String> AE_ENTITY_TYPE = DSL.field(DSL.name("entity_type"), String.class);
    private static final Field<String> AE_ENTITY_ID = DSL.field(DSL.name("entity_id"), String.class);
    private static final Field<String> AE_ACTION = DSL.field(DSL.name("action"), String.class);
    private static final Field<String> AE_BEFORE_STATE_TEXT = DSL.field("before_state::text", String.class);
    private static final Field<String> AE_AFTER_STATE_TEXT = DSL.field("after_state::text", String.class);
    private static final Field<String> AE_IP_HOST = DSL.field("host(ip_address)", String.class);
    private static final Field<String> AE_USER_AGENT = DSL.field(DSL.name("user_agent"), String.class);
    private static final Field<String> AE_REQUEST_ID_TEXT = DSL.field("request_id::text", String.class);
    private static final Field<OffsetDateTime> AE_CREATED_AT = DSL.field(DSL.name("created_at"), OffsetDateTime.class);

    // electronic_signatures table & fields
    private static final Table<Record> ELECTRONIC_SIGNATURES = DSL.table(DSL.name("electronic_signatures"));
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

    public AuditQueryRepository(DSLContext dsl) {
        this.dsl = dsl;
    }

    @Transactional(readOnly = true)
    public AuditPageResponse queryEvents(
            Long cursorId,
            int limit,
            String entityType,
            String action,
            String actorEmail,
            String q,
            Instant from,
            Instant to
    ) {
        long startNanos = System.nanoTime();
        int safeLimit = clampLimit(limit);

        Condition baseCondition = buildFilterCondition(entityType, action, actorEmail, q, from, to);

        Long totalObj = dsl.selectCount()
                .from(AUDIT_EVENTS)
                .where(baseCondition)
                .fetchOne(0, Long.class);
        long totalMatching = totalObj != null ? totalObj : 0L;

        Condition pageCondition = cursorId != null
                ? baseCondition.and(AE_ID.lt(cursorId))
                : baseCondition;

        var records = dsl.select(
                        AE_ID,
                        AE_ACTOR_USER_ID,
                        AE_ACTOR_EMAIL_TEXT.as("actor_email"),
                        AE_ACTOR_NAME,
                        AE_ENTITY_TYPE,
                        AE_ENTITY_ID,
                        AE_ACTION,
                        AE_BEFORE_STATE_TEXT.as("before_state"),
                        AE_AFTER_STATE_TEXT.as("after_state"),
                        AE_IP_HOST.as("ip_address"),
                        AE_REQUEST_ID_TEXT.as("request_id"),
                        AE_CREATED_AT
                )
                .from(AUDIT_EVENTS)
                .where(pageCondition)
                .orderBy(AE_ID.desc())
                .limit(safeLimit + 1)
                .fetch();

        boolean hasMore = records.size() > safeLimit;
        int pageSize = Math.min(records.size(), safeLimit);
        List<AuditEventSummaryDto> items = new ArrayList<>(pageSize);

        for (int i = 0; i < pageSize; i++) {
            Record rec = records.get(i);
            String beforeJson = rec.get("before_state", String.class);
            String afterJson = rec.get("after_state", String.class);
            OffsetDateTime createdOdt = rec.get(AE_CREATED_AT);

            Instant createdInstant = createdOdt != null ? createdOdt.toInstant() : null;
            items.add(new AuditEventSummaryDto(
                    rec.get(AE_ID),
                    rec.get(AE_ACTOR_USER_ID),
                    rec.get("actor_email", String.class),
                    rec.get(AE_ACTOR_NAME),
                    rec.get(AE_ENTITY_TYPE),
                    rec.get(AE_ENTITY_ID),
                    rec.get(AE_ACTION),
                    rec.get("ip_address", String.class),
                    rec.get("request_id", String.class),
                    createdInstant,
                    createdInstant,
                    beforeJson != null && !beforeJson.isBlank(),
                    afterJson != null && !afterJson.isBlank(),
                    JsonDiffCalculator.countChangedFields(beforeJson, afterJson)
            ));
        }

        Long nextCursorId = (hasMore && !items.isEmpty()) ? items.getLast().id() : null;
        long queryTimeMs = (System.nanoTime() - startNanos) / 1_000_000L;

        return new AuditPageResponse(items, nextCursorId, hasMore, totalMatching, totalMatching, queryTimeMs);
    }

    @Transactional(readOnly = true)
    public Optional<AuditEventDetailDto> findEventById(Long id) {
        if (id == null) {
            return Optional.empty();
        }

        Record rec = dsl.select(
                        AE_ID,
                        AE_ACTOR_USER_ID,
                        AE_ACTOR_EMAIL_TEXT.as("actor_email"),
                        AE_ACTOR_NAME,
                        AE_ENTITY_TYPE,
                        AE_ENTITY_ID,
                        AE_ACTION,
                        AE_BEFORE_STATE_TEXT.as("before_state"),
                        AE_AFTER_STATE_TEXT.as("after_state"),
                        AE_IP_HOST.as("ip_address"),
                        AE_USER_AGENT,
                        AE_REQUEST_ID_TEXT.as("request_id"),
                        AE_CREATED_AT
                )
                .from(AUDIT_EVENTS)
                .where(AE_ID.eq(id))
                .fetchOne();

        if (rec == null) {
            return Optional.empty();
        }

        String entityType = rec.get(AE_ENTITY_TYPE);
        String entityId = rec.get(AE_ENTITY_ID);
        String beforeJson = rec.get("before_state", String.class);
        String afterJson = rec.get("after_state", String.class);
        OffsetDateTime createdOdt = rec.get(AE_CREATED_AT);

        Object beforeState = JsonDiffCalculator.parseJsonObjectOrNull(beforeJson);
        Object afterState = JsonDiffCalculator.parseJsonObjectOrNull(afterJson);
        List<AuditDiffEntry> diffs = JsonDiffCalculator.computeDiffs(beforeJson, afterJson);
        List<ElectronicSignatureDto> relatedSignatures = findRelatedSignatures(entityType, entityId);

        Instant createdInstant = createdOdt != null ? createdOdt.toInstant() : null;
        return Optional.of(new AuditEventDetailDto(
                rec.get(AE_ID),
                rec.get(AE_ACTOR_USER_ID),
                rec.get("actor_email", String.class),
                rec.get(AE_ACTOR_NAME),
                entityType,
                entityId,
                rec.get(AE_ACTION),
                rec.get("ip_address", String.class),
                rec.get(AE_USER_AGENT),
                rec.get("request_id", String.class),
                createdInstant,
                createdInstant,
                beforeState,
                afterState,
                diffs,
                relatedSignatures,
                relatedSignatures
        ));
    }

    @Transactional(readOnly = true)
    public AuditFilterOptionsDto findFilterOptions() {
        List<String> entityTypes = dsl.selectDistinct(AE_ENTITY_TYPE)
                .from(AUDIT_EVENTS)
                .where(AE_ENTITY_TYPE.isNotNull())
                .orderBy(AE_ENTITY_TYPE.asc())
                .fetchInto(String.class);

        List<String> actions = dsl.selectDistinct(AE_ACTION)
                .from(AUDIT_EVENTS)
                .where(AE_ACTION.isNotNull())
                .orderBy(AE_ACTION.asc())
                .fetchInto(String.class);

        List<AuditActorOption> actors = dsl.selectDistinct(
                        AE_ACTOR_EMAIL_TEXT.as("actor_email_text"),
                        AE_ACTOR_NAME
                )
                .from(AUDIT_EVENTS)
                .where(AE_ACTOR_EMAIL_TEXT.isNotNull())
                .orderBy(AE_ACTOR_EMAIL_TEXT.asc(), AE_ACTOR_NAME.asc())
                .fetch(rec -> new AuditActorOption(
                        rec.get("actor_email_text", String.class),
                        rec.get(AE_ACTOR_NAME)
                ));

        return new AuditFilterOptionsDto(entityTypes, actions, actors);
    }

    @Transactional(readOnly = true)
    public long streamCsvExport(
            PrintWriter writer,
            String entityType,
            String action,
            String actorEmail,
            String q,
            Instant from,
            Instant to,
            int maxRows
    ) {
        int safeMaxRows = clampExportRows(maxRows);
        Condition filterCondition = buildFilterCondition(entityType, action, actorEmail, q, from, to);

        writer.println(
                "id,created_at,actor_user_id,actor_email,actor_name,entity_type,entity_id,action,ip_address,request_id,changed_fields,before_state,after_state"
        );

        long exported = 0L;
        try (var cursor = dsl.select(
                        AE_ID,
                        AE_CREATED_AT,
                        AE_ACTOR_USER_ID,
                        AE_ACTOR_EMAIL_TEXT.as("actor_email"),
                        AE_ACTOR_NAME,
                        AE_ENTITY_TYPE,
                        AE_ENTITY_ID,
                        AE_ACTION,
                        AE_IP_HOST.as("ip_address"),
                        AE_REQUEST_ID_TEXT.as("request_id"),
                        AE_BEFORE_STATE_TEXT.as("before_state"),
                        AE_AFTER_STATE_TEXT.as("after_state")
                )
                .from(AUDIT_EVENTS)
                .where(filterCondition)
                .orderBy(AE_ID.desc())
                .limit(safeMaxRows)
                .fetchSize(STREAM_FETCH_SIZE)
                .fetchLazy()) {

            while (cursor.hasNext()) {
                Record rec = cursor.fetchNext();
                if (rec == null) {
                    break;
                }
                OffsetDateTime createdOdt = rec.get(AE_CREATED_AT);
                String beforeJson = rec.get("before_state", String.class);
                String afterJson = rec.get("after_state", String.class);
                int changedCount = JsonDiffCalculator.countChangedFields(beforeJson, afterJson);

                writer.print(escapeCsvCell(valueOrEmpty(rec.get(AE_ID))));
                writer.print(',');
                writer.print(escapeCsvCell(createdOdt != null ? createdOdt.toInstant().toString() : ""));
                writer.print(',');
                writer.print(escapeCsvCell(valueOrEmpty(rec.get(AE_ACTOR_USER_ID))));
                writer.print(',');
                writer.print(escapeCsvCell(rec.get("actor_email", String.class)));
                writer.print(',');
                writer.print(escapeCsvCell(rec.get(AE_ACTOR_NAME)));
                writer.print(',');
                writer.print(escapeCsvCell(rec.get(AE_ENTITY_TYPE)));
                writer.print(',');
                writer.print(escapeCsvCell(rec.get(AE_ENTITY_ID)));
                writer.print(',');
                writer.print(escapeCsvCell(rec.get(AE_ACTION)));
                writer.print(',');
                writer.print(escapeCsvCell(rec.get("ip_address", String.class)));
                writer.print(',');
                writer.print(escapeCsvCell(rec.get("request_id", String.class)));
                writer.print(',');
                writer.print(escapeCsvCell(Integer.toString(changedCount)));
                writer.print(',');
                writer.print(escapeCsvCell(beforeJson));
                writer.print(',');
                writer.println(escapeCsvCell(afterJson));

                exported++;
                if (exported % STREAM_FETCH_SIZE == 0) {
                    writer.flush();
                }
            }
        }

        writer.flush();
        return exported;
    }

    /**
     * Neutralizes spreadsheet formula injection (CWE-1236) by prefixing cells
     * starting with '=', '+', '-', '@', '\t', or '\r' with a single quote.
     */
    public static String sanitizeCsvCell(String value) {
        if (value == null || value.isEmpty()) {
            return "";
        }
        char first = value.charAt(0);
        if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
            return "'" + value;
        }
        return value;
    }

    /**
     * Applies formula-injection neutralization followed by RFC 4180 CSV escaping.
     */
    public static String escapeCsvCell(String value) {
        String sanitized = sanitizeCsvCell(value);
        boolean needsQuoting = sanitized.indexOf(',') >= 0
                || sanitized.indexOf('"') >= 0
                || sanitized.indexOf('\n') >= 0
                || sanitized.indexOf('\r') >= 0;
        if (!needsQuoting) {
            return sanitized;
        }
        return "\"" + sanitized.replace("\"", "\"\"") + "\"";
    }

    private List<ElectronicSignatureDto> findRelatedSignatures(String entityType, String entityId) {
        if (entityType == null || entityType.isBlank() || entityId == null || entityId.isBlank()) {
            return List.of();
        }
        long numericEntityId;
        try {
            numericEntityId = Long.parseLong(entityId.trim());
        } catch (NumberFormatException ex) {
            return List.of();
        }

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
                .where(ES_ENTITY_TYPE.equalIgnoreCase(entityType.trim()))
                .and(ES_ENTITY_ID.eq(numericEntityId))
                .orderBy(ES_SIGNED_AT.desc(), ES_ID.desc())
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

    private static Condition buildFilterCondition(
            String entityType,
            String action,
            String actorEmail,
            String q,
            Instant from,
            Instant to
    ) {
        Condition condition = DSL.noCondition();

        if (entityType != null && !entityType.isBlank()) {
            condition = condition.and(AE_ENTITY_TYPE.equalIgnoreCase(entityType.trim()));
        }
        if (action != null && !action.isBlank()) {
            condition = condition.and(AE_ACTION.equalIgnoreCase(action.trim()));
        }
        if (actorEmail != null && !actorEmail.isBlank()) {
            condition = condition.and(AE_ACTOR_EMAIL_TEXT.equalIgnoreCase(actorEmail.trim()));
        }
        if (from != null) {
            condition = condition.and(AE_CREATED_AT.ge(OffsetDateTime.ofInstant(from, ZoneOffset.UTC)));
        }
        if (to != null) {
            condition = condition.and(AE_CREATED_AT.le(OffsetDateTime.ofInstant(to, ZoneOffset.UTC)));
        }
        if (q != null && !q.isBlank()) {
            String term = q.trim();
            Condition searchCond = AE_ACTOR_EMAIL_TEXT.containsIgnoreCase(term)
                    .or(AE_ACTOR_NAME.containsIgnoreCase(term))
                    .or(AE_ENTITY_TYPE.containsIgnoreCase(term))
                    .or(AE_ENTITY_ID.containsIgnoreCase(term))
                    .or(AE_ACTION.containsIgnoreCase(term))
                    .or(AE_IP_HOST.containsIgnoreCase(term))
                    .or(AE_REQUEST_ID_TEXT.containsIgnoreCase(term))
                    .or(AE_BEFORE_STATE_TEXT.containsIgnoreCase(term))
                    .or(AE_AFTER_STATE_TEXT.containsIgnoreCase(term));
            condition = condition.and(searchCond);
        }

        return condition;
    }

    private static int clampLimit(int limit) {
        if (limit <= 0) {
            return DEFAULT_LIMIT;
        }
        return Math.min(limit, MAX_LIMIT);
    }

    private static int clampExportRows(int maxRows) {
        if (maxRows <= 0) {
            return DEFAULT_EXPORT_MAX_ROWS;
        }
        return Math.min(maxRows, MAX_EXPORT_ROWS);
    }

    private static String valueOrEmpty(Object value) {
        return value != null ? value.toString() : "";
    }
}
