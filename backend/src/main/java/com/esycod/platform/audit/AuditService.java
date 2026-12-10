package com.esycod.platform.audit;

import jakarta.servlet.http.HttpServletRequest;
import java.sql.Types;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.SqlParameterValue;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/**
 * 21 CFR Part 11 immutable audit trail writer backed by PostgreSQL audit_events.
 * Uses JdbcTemplate + Jackson 3 JsonMapper with explicit JSONB and INET casts.
 */
@Service
public class AuditService {

    private static final String INSERT_SQL = """
            INSERT INTO audit_events (
                actor_user_id,
                actor_email,
                actor_name,
                entity_type,
                entity_id,
                action,
                before_state,
                after_state,
                ip_address,
                user_agent,
                request_id
            ) VALUES (
                ?, ?, ?, ?, ?, ?,
                CAST(? AS jsonb),
                CAST(? AS jsonb),
                CAST(? AS inet),
                ?, ?
            )
            """;

    private final JdbcTemplate jdbcTemplate;
    private final JsonMapper jsonMapper;

    public AuditService(JdbcTemplate jdbcTemplate, JsonMapper jsonMapper) {
        this.jdbcTemplate = jdbcTemplate;
        this.jsonMapper = jsonMapper;
    }

    public void log(
            Long actorUserId,
            String actorEmail,
            String actorName,
            String entityType,
            String entityId,
            String action,
            Object beforeState,
            Object afterState,
            HttpServletRequest request
    ) {
        String beforeJson = toJsonOrNull(beforeState);
        String afterJson = toJsonOrNull(afterState);
        String ipAddress = extractClientIp(request);
        String userAgent = request != null ? truncate(request.getHeader("User-Agent"), 1000) : null;
        UUID requestId = resolveRequestId(request);

        jdbcTemplate.update(
                INSERT_SQL,
                new SqlParameterValue(Types.BIGINT, actorUserId),
                actorEmail != null ? actorEmail : "system@esycod.local",
                actorName != null ? actorName : "System",
                entityType,
                entityId != null ? entityId : "N/A",
                action,
                new SqlParameterValue(Types.VARCHAR, beforeJson),
                new SqlParameterValue(Types.VARCHAR, afterJson),
                new SqlParameterValue(Types.VARCHAR, ipAddress),
                new SqlParameterValue(Types.VARCHAR, userAgent),
                requestId
        );
    }

    private String toJsonOrNull(Object value) {
        if (value == null) {
            return null;
        }
        return jsonMapper.writeValueAsString(value);
    }

    public static String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        String candidate = (forwarded != null && !forwarded.isBlank())
                ? forwarded.split(",")[0].trim()
                : request.getRemoteAddr();
        if (candidate == null || candidate.isBlank()) {
            return null;
        }
        // Strip IPv6 zone index if present (e.g. fe80::1%eth0)
        int zoneIdx = candidate.indexOf('%');
        if (zoneIdx > 0) {
            candidate = candidate.substring(0, zoneIdx);
        }
        return candidate;
    }

    private static UUID resolveRequestId(HttpServletRequest request) {
        if (request != null) {
            String header = request.getHeader("X-Request-Id");
            if (header != null && !header.isBlank()) {
                try {
                    return UUID.fromString(header.trim());
                } catch (IllegalArgumentException ignored) {
                    // Fall through to generated UUID
                }
            }
        }
        return UUID.randomUUID();
    }

    private static String truncate(String value, int maxLen) {
        if (value == null || value.length() <= maxLen) {
            return value;
        }
        return value.substring(0, maxLen);
    }
}
