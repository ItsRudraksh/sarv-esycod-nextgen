package com.esycod.platform.common;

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
        return new DashboardSummaryDto(
                count("manufacturers"),
                count("categories"),
                count("product_types"),
                count("uoms"),
                count("products"),
                count("users"),
                count("batches")
        );
    }

    private long count(String tableName) {
        Long value = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM " + tableName, Long.class);
        return value != null ? value : 0L;
    }

    public record DashboardSummaryDto(
            long manufacturers,
            long categories,
            long productTypes,
            long uoms,
            long products,
            long users,
            long batches
    ) {
    }
}
