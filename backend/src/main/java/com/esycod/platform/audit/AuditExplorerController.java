package com.esycod.platform.audit;

import com.esycod.platform.audit.AuditExplorerDtos.AuditEventDetailDto;
import com.esycod.platform.audit.AuditExplorerDtos.AuditFilterOptionsDto;
import com.esycod.platform.audit.AuditExplorerDtos.AuditPageResponse;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 21 CFR Part 11 immutable audit trail explorer & streaming CSV export controller.
 * Restricted to Admin and Manager roles.
 */
@RestController
@RequestMapping("/api/v1/audit")
public class AuditExplorerController {

    private final AuditQueryRepository auditQueryRepository;
    private final AuditService auditService;

    public AuditExplorerController(AuditQueryRepository auditQueryRepository, AuditService auditService) {
        this.auditQueryRepository = auditQueryRepository;
        this.auditService = auditService;
    }

    @GetMapping("/events")
    @PreAuthorize("@perm.isAdmin(authentication) or @perm.isManager(authentication)")
    public AuditPageResponse listEvents(
            @RequestParam(required = false) Long cursorId,
            @RequestParam(defaultValue = "50") int limit,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String actorEmail,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to
    ) {
        Instant fromInstant = parseTimestampParam(from, false);
        Instant toInstant = parseTimestampParam(to, true);
        return auditQueryRepository.queryEvents(
                cursorId, limit, entityType, action, actorEmail, q, fromInstant, toInstant);
    }

    @GetMapping("/events/{id}")
    @PreAuthorize("@perm.isAdmin(authentication) or @perm.isManager(authentication)")
    public AuditEventDetailDto getEvent(@PathVariable Long id) {
        return auditQueryRepository.findEventById(id)
                .orElseThrow(() -> new EntityNotFoundException("Audit event not found: " + id));
    }

    @GetMapping("/filters")
    @PreAuthorize("@perm.isAdmin(authentication) or @perm.isManager(authentication)")
    public AuditFilterOptionsDto getFilterOptions() {
        return auditQueryRepository.findFilterOptions();
    }

    @GetMapping("/export.csv")
    @PreAuthorize("@perm.isAdmin(authentication) or @perm.isManager(authentication)")
    public void exportCsv(
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String actorEmail,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(defaultValue = "10000") int maxRows,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request,
            HttpServletResponse response
    ) throws IOException {
        Instant fromInstant = parseTimestampParam(from, false);
        Instant toInstant = parseTimestampParam(to, true);

        response.setContentType("text/csv; charset=UTF-8");
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setHeader("Content-Disposition", "attachment; filename=\"esycod-audit-trail.csv\"");
        response.setHeader("Cache-Control", "no-store");

        long exportedRows = auditQueryRepository.streamCsvExport(
                response.getWriter(),
                entityType,
                action,
                actorEmail,
                q,
                fromInstant,
                toInstant,
                maxRows
        );

        Map<String, Object> exportDetails = new LinkedHashMap<>();
        exportDetails.put("exportedRows", exportedRows);
        exportDetails.put("maxRows", maxRows);
        if (entityType != null && !entityType.isBlank()) {
            exportDetails.put("entityType", entityType.trim());
        }
        if (action != null && !action.isBlank()) {
            exportDetails.put("action", action.trim());
        }
        if (actorEmail != null && !actorEmail.isBlank()) {
            exportDetails.put("actorEmail", actorEmail.trim());
        }
        if (q != null && !q.isBlank()) {
            exportDetails.put("q", q.trim());
        }
        if (fromInstant != null) {
            exportDetails.put("from", fromInstant.toString());
        }
        if (toInstant != null) {
            exportDetails.put("to", toInstant.toString());
        }

        auditService.log(
                actor != null ? actor.getId() : null,
                actor != null ? actor.getEmail() : null,
                actor != null ? actor.getDisplayName() : null,
                "AUDIT_EVENT",
                "EXPORT",
                "AUDIT_EXPORT",
                null,
                exportDetails,
                request
        );
    }

    private static Instant parseTimestampParam(String raw, boolean endOfDayIfDateOnly) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String trimmed = raw.trim();
        try {
            return Instant.parse(trimmed);
        } catch (DateTimeParseException ignored) {
            // Fall through to YYYY-MM-DD local date parsing
        }
        try {
            LocalDate date = LocalDate.parse(trimmed);
            if (endOfDayIfDateOnly) {
                return date.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant().minusNanos(1);
            }
            return date.atStartOfDay(ZoneOffset.UTC).toInstant();
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException(
                    "Invalid date/timestamp parameter '" + trimmed + "'. Use ISO-8601 or YYYY-MM-DD.");
        }
    }
}
