package com.esycod.platform.common;

import com.esycod.platform.batch.BatchStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardSummaryController {

    private final JdbcTemplate jdbcTemplate;

    public DashboardSummaryController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/summary")
    public DashboardSummaryDto summary() {
        long totalBatches = count("batches");
        return new DashboardSummaryDto(
                count("manufacturers"),
                count("categories"),
                count("product_types"),
                count("uoms"),
                count("products"),
                count("users"),
                totalBatches,
                totalBatches,
                countBatchesByStatus(BatchStatus.FOR_PRODUCTION),
                countBatchesByStatus(BatchStatus.FOR_QA),
                countBatchesByStatus(BatchStatus.APPROVED),
                countBatchesByStatus(BatchStatus.SCRAPPED),
                countActiveChecklists()
        );
    }

    private long count(String tableName) {
        Long value = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM " + tableName, Long.class);
        return value != null ? value : 0L;
    }

    private long countBatchesByStatus(short status) {
        Long value = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM batches WHERE status = ?", Long.class, status);
        return value != null ? value : 0L;
    }

    private long countActiveChecklists() {
        Long value = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM checklists WHERE is_active = TRUE", Long.class);
        return value != null ? value : 0L;
    }

    public record DashboardSummaryDto(
            long manufacturers,
            long categories,
            long productTypes,
            long uoms,
            long products,
            long users,
            long batches,
            long totalBatches,
            long batchesForProduction,
            long batchesForQa,
            long batchesApproved,
            long batchesScrapped,
            long activeChecklists
    ) {
    }
}
