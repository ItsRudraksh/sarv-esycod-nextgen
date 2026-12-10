package com.esycod.platform.search;

import java.util.List;

/**
 * Phase 4 Global Command Palette (Cmd+K) search DTOs.
 */
public final class GlobalSearchDtos {

    private GlobalSearchDtos() {
    }

    public record GlobalSearchResultDto(
            String type,
            Long id,
            String title,
            String subtitle,
            String code,
            String badge,
            Integer status,
            String statusLabel,
            Long batchId,
            String route
    ) {
    }

    public record GlobalSearchResponse(
            String query,
            long queryTimeMs,
            int totalHits,
            List<GlobalSearchResultDto> results,
            List<GlobalSearchResultDto> batches,
            List<GlobalSearchResultDto> containers,
            List<GlobalSearchResultDto> products,
            List<GlobalSearchResultDto> manufacturers
    ) {
    }
}
