package com.esycod.platform.checklist;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchRepository;
import com.esycod.platform.batch.BatchStateMachine;
import com.esycod.platform.checklist.ChecklistDtos.BatchChecklistDto;
import com.esycod.platform.checklist.ChecklistDtos.BatchChecklistItemInput;
import com.esycod.platform.checklist.ChecklistDtos.BatchChecklistSaveRequest;
import com.esycod.platform.checklist.ChecklistDtos.ChecklistDto;
import com.esycod.platform.checklist.ChecklistDtos.ChecklistRequest;
import com.esycod.platform.common.TextSanitizer;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.SqlParameterValue;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Manages QA checklist master definitions and per-batch QA checklist evaluations.
 * Uses JdbcTemplate + Jackson 3 JsonMapper + explicit CAST(? AS jsonb) to avoid
 * Hibernate 7 ddl-auto=validate JSONB mapping issues.
 */
@Service
public class ChecklistService {

    private static final Set<String> ALLOWED_INPUT_TYPES = Set.of("YES_NO_NA", "DROPDOWN", "MULTI_CHOICE");

    private static final String SELECT_CHECKLISTS_SQL = """
            SELECT id, name, description, input_type, options::text AS options_json,
                   remarks, is_active, created_at, updated_at, version
            FROM checklists
            """;

    private static final String SELECT_BATCH_CHECKLISTS_SQL = """
            SELECT
                bc.id,
                bc.batch_id,
                c.id AS checklist_id,
                c.name AS checklist_name,
                c.description,
                c.input_type,
                c.options::text AS options_json,
                bc.result::text AS result_json,
                bc.remarks,
                bc.approved_by,
                bc.approved_at,
                bc.created_at,
                bc.version
            FROM checklists c
            LEFT JOIN batch_checklists bc ON bc.checklist_id = c.id AND bc.batch_id = ?
            WHERE c.is_active = TRUE OR bc.id IS NOT NULL
            ORDER BY c.id ASC
            """;

    private final JdbcTemplate jdbcTemplate;
    private final JsonMapper jsonMapper;
    private final BatchRepository batchRepository;
    private final BatchStateMachine batchStateMachine;
    private final AuditService auditService;

    public ChecklistService(
            JdbcTemplate jdbcTemplate,
            JsonMapper jsonMapper,
            BatchRepository batchRepository,
            BatchStateMachine batchStateMachine,
            AuditService auditService
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.jsonMapper = jsonMapper;
        this.batchRepository = batchRepository;
        this.batchStateMachine = batchStateMachine;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<ChecklistDto> list(boolean activeOnly) {
        String sql = SELECT_CHECKLISTS_SQL
                + (activeOnly ? " WHERE is_active = TRUE " : "")
                + " ORDER BY id ASC";
        return jdbcTemplate.query(sql, (rs, rowNum) -> mapChecklist(
                rs.getLong("id"),
                rs.getString("name"),
                rs.getString("description"),
                rs.getString("input_type"),
                rs.getString("options_json"),
                rs.getString("remarks"),
                rs.getBoolean("is_active"),
                toInstant(rs.getTimestamp("created_at")),
                toInstant(rs.getTimestamp("updated_at")),
                rs.getLong("version")
        ));
    }

    @Transactional(readOnly = true)
    public ChecklistDto getById(Long id) {
        List<ChecklistDto> rows = jdbcTemplate.query(
                SELECT_CHECKLISTS_SQL + " WHERE id = ?",
                (rs, rowNum) -> mapChecklist(
                        rs.getLong("id"),
                        rs.getString("name"),
                        rs.getString("description"),
                        rs.getString("input_type"),
                        rs.getString("options_json"),
                        rs.getString("remarks"),
                        rs.getBoolean("is_active"),
                        toInstant(rs.getTimestamp("created_at")),
                        toInstant(rs.getTimestamp("updated_at")),
                        rs.getLong("version")
                ),
                id
        );
        if (rows.isEmpty()) {
            throw new EntityNotFoundException("Checklist not found: " + id);
        }
        return rows.getFirst();
    }

    @Transactional
    public ChecklistDto create(ChecklistRequest req, EsycodUserDetails actor, HttpServletRequest request) {
        String name = TextSanitizer.requireNonBlankPlainText(req.name(), "name");
        String description = TextSanitizer.requirePlainText(req.description());
        String inputType = normalizeAndValidateInputType(req.inputType());
        List<String> sanitizedOptions = sanitizeOptions(inputType, req.options());
        String remarks = TextSanitizer.requirePlainText(req.remarks());
        boolean isActive = req.isActive() == null || req.isActive();

        String optionsJson = sanitizedOptions != null ? jsonMapper.writeValueAsString(sanitizedOptions) : null;

        Long id = jdbcTemplate.queryForObject(
                """
                INSERT INTO checklists (
                    name, description, input_type, options, remarks, is_active, created_by, updated_by
                ) VALUES (
                    ?, ?, ?, CAST(? AS jsonb), ?, ?, ?, ?
                )
                RETURNING id
                """,
                Long.class,
                name,
                new SqlParameterValue(Types.VARCHAR, description),
                inputType,
                new SqlParameterValue(Types.VARCHAR, optionsJson),
                new SqlParameterValue(Types.VARCHAR, remarks),
                isActive,
                actor.getId(),
                actor.getId()
        );

        ChecklistDto created = getById(id);
        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "CHECKLIST", String.valueOf(id), "CREATE",
                null, created, request
        );
        return created;
    }

    @Transactional
    public ChecklistDto update(Long id, ChecklistRequest req, EsycodUserDetails actor, HttpServletRequest request) {
        ChecklistDto before = getById(id);

        String name = TextSanitizer.requireNonBlankPlainText(req.name(), "name");
        String description = TextSanitizer.requirePlainText(req.description());
        String inputType = normalizeAndValidateInputType(req.inputType());
        List<String> sanitizedOptions = sanitizeOptions(inputType, req.options());
        String remarks = TextSanitizer.requirePlainText(req.remarks());
        boolean isActive = req.isActive() != null ? req.isActive() : before.isActive();

        String optionsJson = sanitizedOptions != null ? jsonMapper.writeValueAsString(sanitizedOptions) : null;

        int updated = jdbcTemplate.update(
                """
                UPDATE checklists
                SET name = ?,
                    description = ?,
                    input_type = ?,
                    options = CAST(? AS jsonb),
                    remarks = ?,
                    is_active = ?,
                    updated_by = ?,
                    updated_at = NOW(),
                    version = version + 1
                WHERE id = ?
                """,
                name,
                new SqlParameterValue(Types.VARCHAR, description),
                inputType,
                new SqlParameterValue(Types.VARCHAR, optionsJson),
                new SqlParameterValue(Types.VARCHAR, remarks),
                isActive,
                actor.getId(),
                id
        );
        if (updated == 0) {
            throw new EntityNotFoundException("Checklist not found: " + id);
        }

        ChecklistDto after = getById(id);
        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "CHECKLIST", String.valueOf(id), "UPDATE",
                before, after, request
        );
        return after;
    }

    @Transactional(readOnly = true)
    public List<BatchChecklistDto> getBatchChecklists(Long batchId) {
        if (!batchRepository.existsById(batchId)) {
            throw new EntityNotFoundException("Batch not found: " + batchId);
        }
        return jdbcTemplate.query(
                SELECT_BATCH_CHECKLISTS_SQL,
                (rs, rowNum) -> {
                    Long bcId = rs.getObject("id") != null ? rs.getLong("id") : null;
                    Long approvedByVal = rs.getObject("approved_by") != null ? rs.getLong("approved_by") : null;
                    Long versionVal = rs.getObject("version") != null ? rs.getLong("version") : 0L;
                    return new BatchChecklistDto(
                            bcId,
                            batchId,
                            rs.getLong("checklist_id"),
                            rs.getString("checklist_name"),
                            rs.getString("description"),
                            rs.getString("input_type"),
                            parseOptions(rs.getString("options_json")),
                            parseJsonObject(rs.getString("result_json")),
                            rs.getString("remarks"),
                            approvedByVal,
                            toInstant(rs.getTimestamp("approved_at")),
                            toInstant(rs.getTimestamp("created_at")),
                            versionVal
                    );
                },
                batchId
        );
    }

    @Transactional
    public List<BatchChecklistDto> saveBatchChecklists(
            Long batchId,
            BatchChecklistSaveRequest req,
            EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + batchId));
        batchStateMachine.assertInQaReview(batch);

        List<BatchChecklistDto> before = getBatchChecklists(batchId);

        for (BatchChecklistItemInput item : req.responses()) {
            ChecklistDto checklist = getById(item.checklistId());
            if (!checklist.isActive()) {
                throw new IllegalArgumentException("Checklist is inactive: " + checklist.name());
            }
            String sanitizedRemarks = TextSanitizer.requirePlainText(item.remarks());
            String resultJson = jsonMapper.writeValueAsString(item.value());

            jdbcTemplate.update(
                    """
                    INSERT INTO batch_checklists (
                        batch_id, checklist_id, result, remarks, approved_by, approved_at, created_by
                    ) VALUES (
                        ?, ?, CAST(? AS jsonb), ?, ?, NOW(), ?
                    )
                    ON CONFLICT (batch_id, checklist_id) DO UPDATE SET
                        result = EXCLUDED.result,
                        remarks = EXCLUDED.remarks,
                        approved_by = EXCLUDED.approved_by,
                        approved_at = NOW(),
                        version = batch_checklists.version + 1
                    """,
                    batchId,
                    item.checklistId(),
                    resultJson,
                    new SqlParameterValue(Types.VARCHAR, sanitizedRemarks),
                    actor.getId(),
                    actor.getId()
            );
        }

        List<BatchChecklistDto> after = getBatchChecklists(batchId);
        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "BATCH_CHECKLIST", String.valueOf(batchId), "UPSERT",
                before, after, request
        );
        return after;
    }

    @Transactional(readOnly = true)
    public List<String> findMissingActiveChecklistNames(Long batchId) {
        return jdbcTemplate.queryForList(
                """
                SELECT c.name
                FROM checklists c
                LEFT JOIN batch_checklists bc
                    ON bc.checklist_id = c.id AND bc.batch_id = ?
                WHERE c.is_active = TRUE
                  AND bc.id IS NULL
                ORDER BY c.id ASC
                """,
                String.class,
                batchId
        );
    }

    private ChecklistDto mapChecklist(
            Long id,
            String name,
            String description,
            String inputType,
            String optionsJson,
            String remarks,
            boolean isActive,
            Instant createdAt,
            Instant updatedAt,
            Long version
    ) {
        return new ChecklistDto(
                id,
                name,
                description,
                inputType,
                parseOptions(optionsJson),
                remarks,
                isActive,
                createdAt,
                updatedAt,
                version
        );
    }

    private String normalizeAndValidateInputType(String rawInputType) {
        String sanitized = TextSanitizer.requireNonBlankPlainText(rawInputType, "inputType")
                .toUpperCase(Locale.ROOT);
        if (!ALLOWED_INPUT_TYPES.contains(sanitized)) {
            throw new IllegalArgumentException(
                    "Invalid inputType: " + rawInputType + ". Allowed values: YES_NO_NA, DROPDOWN, MULTI_CHOICE.");
        }
        return sanitized;
    }

    private List<String> sanitizeOptions(String inputType, List<String> rawOptions) {
        if ("YES_NO_NA".equals(inputType)) {
            if (rawOptions == null || rawOptions.isEmpty()) {
                return null;
            }
        } else {
            if (rawOptions == null || rawOptions.isEmpty()) {
                throw new IllegalArgumentException("options are required for inputType " + inputType);
            }
        }
        List<String> sanitized = new ArrayList<>(rawOptions.size());
        for (String opt : rawOptions) {
            sanitized.add(TextSanitizer.requireNonBlankPlainText(opt, "option"));
        }
        return sanitized;
    }

    private List<String> parseOptions(String optionsJson) {
        if (optionsJson == null || optionsJson.isBlank()) {
            return List.of();
        }
        String[] arr = jsonMapper.readValue(optionsJson, String[].class);
        return arr != null ? Arrays.asList(arr) : List.of();
    }

    private Object parseJsonObject(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        return jsonMapper.readValue(json, Object.class);
    }

    private static Instant toInstant(Timestamp ts) {
        return ts != null ? ts.toInstant() : null;
    }
}
