package com.esycod.platform.security;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.common.TextSanitizer;
import com.esycod.platform.org.UserAccount;
import com.esycod.platform.org.UserAccountRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.SqlParameterValue;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * 21 CFR Part 11 electronic signature service.
 * Re-authenticates the signing user's password, hashes the canonical JSON payload with SHA-256,
 * and records an immutable row in electronic_signatures.
 */
@Service
public class ElectronicSignatureService {

    private static final String INSERT_SQL = """
            INSERT INTO electronic_signatures (
                user_id,
                actor_email,
                actor_name,
                entity_type,
                entity_id,
                action_type,
                meaning,
                reason,
                record_sha256,
                ip_address,
                user_agent
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?,
                CAST(? AS inet),
                ?
            )
            RETURNING id, signed_at
            """;

    private static final String FIND_BY_ENTITY_SQL = """
            SELECT
                id,
                user_id,
                actor_email,
                actor_name,
                entity_type,
                entity_id,
                action_type,
                meaning,
                reason,
                record_sha256,
                host(ip_address) AS ip_address,
                user_agent,
                signed_at
            FROM electronic_signatures
            WHERE entity_type = ? AND entity_id = ?
            ORDER BY signed_at DESC, id DESC
            """;

    private final UserAccountRepository userAccountRepository;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;
    private final JsonMapper jsonMapper;

    public ElectronicSignatureService(
            UserAccountRepository userAccountRepository,
            PasswordEncoder passwordEncoder,
            JdbcTemplate jdbcTemplate,
            JsonMapper jsonMapper
    ) {
        this.userAccountRepository = userAccountRepository;
        this.passwordEncoder = passwordEncoder;
        this.jdbcTemplate = jdbcTemplate;
        this.jsonMapper = jsonMapper;
    }

    @Transactional
    public ElectronicSignatureDto signAndRecord(
            EsycodUserDetails actor,
            String rawPassword,
            String entityType,
            Long entityId,
            String actionType,
            String meaning,
            String reason,
            Object canonicalPayload,
            HttpServletRequest request
    ) {
        if (actor == null || actor.getId() == null) {
            throw new BadCredentialsException("Invalid password for electronic signature");
        }
        if (meaning == null || meaning.isBlank()) {
            throw new IllegalArgumentException("Signature meaning is required");
        }
        String sanitizedMeaning = TextSanitizer.requireNonBlankPlainText(meaning, "meaning");
        String sanitizedReason = TextSanitizer.requirePlainText(reason);

        if (rawPassword == null || rawPassword.isBlank()) {
            throw new BadCredentialsException("Invalid password for electronic signature");
        }

        UserAccount account = userAccountRepository.findById(actor.getId())
                .orElseThrow(() -> new BadCredentialsException("Invalid password for electronic signature"));

        if (!passwordEncoder.matches(rawPassword, account.getPasswordHash())) {
            throw new BadCredentialsException("Invalid password for electronic signature");
        }

        String canonicalJson = jsonMapper.writeValueAsString(
                canonicalPayload != null ? canonicalPayload : Map.of()
        );
        String recordSha256 = sha256Hex(canonicalJson);

        String ipAddress = AuditService.extractClientIp(request);
        if (ipAddress == null || ipAddress.isBlank()) {
            ipAddress = "127.0.0.1";
        }
        String userAgent = request != null ? truncate(request.getHeader("User-Agent"), 1000) : null;

        InsertedSignature inserted = jdbcTemplate.queryForObject(
                INSERT_SQL,
                (rs, rowNum) -> {
                    Timestamp ts = rs.getTimestamp("signed_at");
                    return new InsertedSignature(
                            rs.getLong("id"),
                            ts != null ? ts.toInstant() : Instant.now()
                    );
                },
                account.getId(),
                account.getEmail(),
                account.getDisplayName(),
                entityType,
                entityId,
                actionType,
                sanitizedMeaning,
                new SqlParameterValue(Types.VARCHAR, sanitizedReason),
                recordSha256,
                ipAddress,
                new SqlParameterValue(Types.VARCHAR, userAgent)
        );

        if (inserted == null) {
            throw new IllegalStateException("Failed to persist electronic signature.");
        }

        return new ElectronicSignatureDto(
                inserted.id(),
                account.getId(),
                account.getEmail(),
                account.getDisplayName(),
                entityType,
                entityId,
                actionType,
                sanitizedMeaning,
                sanitizedReason,
                recordSha256,
                ipAddress,
                userAgent,
                inserted.signedAt()
        );
    }

    @Transactional(readOnly = true)
    public List<ElectronicSignatureDto> findByEntity(String entityType, Long entityId) {
        return jdbcTemplate.query(
                FIND_BY_ENTITY_SQL,
                (rs, rowNum) -> {
                    Timestamp ts = rs.getTimestamp("signed_at");
                    String sha = rs.getString("record_sha256");
                    return new ElectronicSignatureDto(
                            rs.getLong("id"),
                            rs.getLong("user_id"),
                            rs.getString("actor_email"),
                            rs.getString("actor_name"),
                            rs.getString("entity_type"),
                            rs.getLong("entity_id"),
                            rs.getString("action_type"),
                            rs.getString("meaning"),
                            rs.getString("reason"),
                            sha != null ? sha.trim() : null,
                            rs.getString("ip_address"),
                            rs.getString("user_agent"),
                            ts != null ? ts.toInstant() : null
                    );
                },
                entityType,
                entityId
        );
    }

    private static String sha256Hex(String payload) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(payload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm is unavailable", ex);
        }
    }

    private static String truncate(String value, int maxLen) {
        if (value == null || value.length() <= maxLen) {
            return value;
        }
        return value.substring(0, maxLen);
    }

    private record InsertedSignature(Long id, Instant signedAt) {
    }
}
