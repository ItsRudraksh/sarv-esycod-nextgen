package com.esycod.platform.batch;

import com.esycod.platform.checklist.ChecklistDtos.BatchChecklistDto;
import com.esycod.platform.security.ElectronicSignatureDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class BatchDtos {

    private BatchDtos() {
    }

    public record BatchSummaryDto(
            Long id,
            Long productId,
            String productCode,
            String productName,
            String productUpic,
            String uomCode,
            String batchNo,
            boolean isLot,
            LocalDate mfgDate,
            LocalDate expiryDate,
            LocalDate retestDate,
            BigDecimal batchSize,
            short uomPrecision,
            String customerName,
            String saleorderNo,
            short status,
            String statusLabel,
            int containerCount,
            int approvedContainerCount,
            Instant createdAt,
            Instant updatedAt,
            Long version
    ) {
    }

    public record BatchContainerDto(
            Long id,
            Long batchId,
            short containerType,
            String containerTypeLabel,
            String sealNo,
            Long uomId,
            String uomCode,
            String containerNo,
            String containerSize,
            String containerArNo,
            BigDecimal tareWeight,
            BigDecimal grossWeight,
            BigDecimal netWeight,
            BigDecimal grossWeightQa,
            BigDecimal gwqDeviation,
            BigDecimal maxAllowedDeviation,
            Boolean gwqWithinTolerance,
            String innerBag,
            String middleBag,
            String outerBag,
            String sscc,
            String qrSignatureB64url,
            String qrKeyId,
            boolean isApproved,
            boolean isScrapped,
            String scrapReason,
            Instant createdAt,
            Instant updatedAt,
            Long version
    ) {
    }

    public record BatchDetailDto(
            Long id,
            Long productId,
            String productCode,
            String productName,
            String productUpic,
            String manufacturerName,
            String uomCode,
            String batchNo,
            boolean isLot,
            LocalDate mfgDate,
            LocalDate expiryDate,
            LocalDate retestDate,
            BigDecimal batchSize,
            String balanceNo,
            BigDecimal leastCount,
            short uomPrecision,
            boolean controlledRoom,
            String storageCondition,
            String saleorderNo,
            String customerName,
            BigDecimal totalDispatchQty,
            boolean specimenCopy,
            int labelCopy,
            boolean outerLabel,
            short status,
            String statusLabel,
            String remarks,
            Long prodApprovedBy,
            Instant prodApprovedAt,
            Long qaApprovedBy,
            Instant qaApprovedAt,
            Long verifiedBy,
            Instant verifiedAt,
            Long scrappedBy,
            Instant scrappedAt,
            String scrapReason,
            Instant createdAt,
            Instant updatedAt,
            Long version,
            List<BatchContainerDto> containers,
            List<BatchChecklistDto> checklistResponses,
            List<ElectronicSignatureDto> signatures
    ) {
    }

    public record CreateUpdateBatchRequest(
            @NotNull Long productId,
            @NotBlank @Size(max = 100) String batchNo,
            Boolean isLot,
            @NotNull LocalDate mfgDate,
            LocalDate expiryDate,
            LocalDate retestDate,
            @NotNull @DecimalMin(value = "0.0001") BigDecimal batchSize,
            @Size(max = 64) String balanceNo,
            @DecimalMin(value = "0.0") BigDecimal leastCount,
            @Min(1) @Max(4) Short uomPrecision,
            Boolean controlledRoom,
            String storageCondition,
            @Size(max = 100) String saleorderNo,
            @Size(max = 200) String customerName,
            @DecimalMin(value = "0.0") BigDecimal totalDispatchQty,
            Boolean specimenCopy,
            @Min(1) Integer labelCopy,
            Boolean outerLabel,
            String remarks,
            @Valid List<ContainerInput> containers
    ) {
    }

    public record ContainerInput(
            Long id,
            @NotNull @Min(1) @Max(6) Short containerType,
            @Size(max = 100) String sealNo,
            @NotNull Long uomId,
            @NotBlank @Size(max = 64) String containerNo,
            @Size(max = 64) String containerSize,
            @Size(max = 100) String containerArNo,
            @NotNull @DecimalMin(value = "0.0") BigDecimal tareWeight,
            @NotNull @DecimalMin(value = "0.0") BigDecimal grossWeight,
            @Size(max = 64) String innerBag,
            @Size(max = 64) String middleBag,
            @Size(max = 64) String outerBag,
            @Size(max = 19) String sscc,
            Boolean isScrapped,
            String scrapReason
    ) {
    }

    public record QaContainerUpdateRequest(
            @NotEmpty @Valid List<QaContainerItem> containers
    ) {
    }

    public record QaContainerItem(
            @NotNull Long id,
            BigDecimal grossWeightQa,
            @Size(max = 100) String sealNo,
            Boolean isApproved
    ) {
    }

    public record ESignTransitionRequest(
            @NotBlank String password,
            @NotBlank @Size(max = 255) String meaning,
            String reason
    ) {
    }
}
