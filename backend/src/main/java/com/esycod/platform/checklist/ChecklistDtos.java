package com.esycod.platform.checklist;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class ChecklistDtos {

    private ChecklistDtos() {
    }

    public record ChecklistDto(
            Long id,
            String name,
            String description,
            String inputType,
            List<String> options,
            String remarks,
            boolean isActive,
            Instant createdAt,
            Instant updatedAt,
            Long version
    ) {
    }

    public record ChecklistRequest(
            @NotBlank @Size(max = 200) String name,
            String description,
            @NotBlank @Size(max = 32) String inputType,
            List<String> options,
            String remarks,
            Boolean isActive
    ) {
    }

    public record BatchChecklistDto(
            Long id,
            Long batchId,
            Long checklistId,
            String name,
            String description,
            String inputType,
            List<String> options,
            Object value,
            String remarks,
            Long approvedBy,
            Instant approvedAt,
            Instant createdAt,
            Long version
    ) {
    }

    public record BatchChecklistSaveRequest(
            @NotEmpty @Valid List<BatchChecklistItemInput> responses
    ) {
    }

    public record BatchChecklistItemInput(
            @NotNull Long checklistId,
            @NotNull Object value,
            String remarks
    ) {
    }
}
