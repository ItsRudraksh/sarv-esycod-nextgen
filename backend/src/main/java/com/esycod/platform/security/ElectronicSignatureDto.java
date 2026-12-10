package com.esycod.platform.security;

import java.time.Instant;

public record ElectronicSignatureDto(
        Long id,
        Long userId,
        String actorEmail,
        String actorName,
        String entityType,
        Long entityId,
        String actionType,
        String meaning,
        String reason,
        String recordSha256,
        String ipAddress,
        String userAgent,
        Instant signedAt
) {
}
