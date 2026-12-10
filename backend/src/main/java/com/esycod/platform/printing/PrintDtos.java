package com.esycod.platform.printing;

import jakarta.validation.constraints.NotBlank;
import java.time.Instant;

public final class PrintDtos {

    private PrintDtos() {
    }

    public record PrintEventDto(
            Long id,
            Long batchId,
            String printType,
            int copyNumber,
            boolean isReprint,
            String reprintReason,
            Long esigId,
            Long printedBy,
            String printedByName,
            String ipAddress,
            Instant printedAt
    ) {
    }

    public record PrintRequest(
            @NotBlank String printType,
            Boolean specimenCopy,
            String password,
            String meaning,
            String reprintReason
    ) {
    }

    public record ContainerQrPayloadDto(
            Long containerId,
            String containerNo,
            String sscc,
            String qrPayload,
            String qrSignatureB64url,
            String qrKeyId,
            String verifyPath
    ) {
    }
}
