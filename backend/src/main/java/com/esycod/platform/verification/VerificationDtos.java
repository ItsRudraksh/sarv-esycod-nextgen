package com.esycod.platform.verification;

import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public final class VerificationDtos {

    private VerificationDtos() {
    }

    public record PublicVerifyResponse(
            boolean valid,
            String status,
            String sscc,
            String upic,
            String batchNo,
            String productName,
            String productCode,
            String manufacturerName,
            String drugLicenseNo,
            LocalDate mfgDate,
            LocalDate expiryDate,
            LocalDate retestDate,
            String containerNo,
            String containerTypeLabel,
            BigDecimal grossWeight,
            BigDecimal netWeight,
            String uomCode,
            String storageCondition,
            String batchStatusLabel,
            String keyId,
            Instant verifiedAt
    ) {
        public static PublicVerifyResponse notFound(String sscc) {
            return new PublicVerifyResponse(
                    false, "NOT_FOUND", sscc, null, null, null, null, null, null,
                    null, null, null, null, null, null, null, null, null, null, null, Instant.now());
        }
    }

    public record QrVerifyRequest(
            @NotBlank String qrPayload,
            String proofWebpBase64
    ) {
    }

    public record QrVerificationDto(
            Long id,
            Long batchId,
            Long containerId,
            String containerNo,
            String scannedSscc,
            String scannedUpic,
            String scannedBatchNo,
            boolean signatureValid,
            String matchStatus,
            String proofSha256,
            Long verifiedBy,
            String verifiedByName,
            String ipAddress,
            Instant verifiedAt
    ) {
    }
}
