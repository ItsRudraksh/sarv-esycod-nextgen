package com.esycod.platform.audit;

import com.esycod.platform.security.ElectronicSignatureDto;
import java.time.Instant;
import java.util.List;

/**
 * DTO records for Phase 4 Immutable Audit Trail Explorer (jOOQ).
 */
public final class AuditExplorerDtos {

    private AuditExplorerDtos() {
    }

    public record AuditEventSummaryDto(
            Long id,
            Long actorUserId,
            String actorEmail,
            String actorName,
            String entityType,
            String entityId,
            String action,
            String ipAddress,
            String requestId,
            Instant createdAt,
            Instant occurredAt,
            boolean hasBeforeState,
            boolean hasAfterState,
            int changedFieldCount
    ) {
    }

    public record AuditDiffEntry(
            String path,
            String field,
            String changeType,
            String beforeValue,
            String afterValue
    ) {
        public AuditDiffEntry(String path, String changeType, String beforeValue, String afterValue) {
            this(path, path, changeType, beforeValue, afterValue);
        }
    }

    public record AuditEventDetailDto(
            Long id,
            Long actorUserId,
            String actorEmail,
            String actorName,
            String entityType,
            String entityId,
            String action,
            String ipAddress,
            String userAgent,
            String requestId,
            Instant createdAt,
            Instant occurredAt,
            Object beforeState,
            Object afterState,
            List<AuditDiffEntry> diffs,
            List<ElectronicSignatureDto> relatedSignatures,
            List<ElectronicSignatureDto> linkedSignatures
    ) {
    }

    public record AuditPageResponse(
            List<AuditEventSummaryDto> items,
            Long nextCursorId,
            boolean hasMore,
            long totalMatching,
            long totalCount,
            long queryTimeMs
    ) {
    }

    public record AuditActorOption(
            String email,
            String name
    ) {
    }

    public record AuditFilterOptionsDto(
            List<String> entityTypes,
            List<String> actions,
            List<AuditActorOption> actors
    ) {
    }
}
