package com.esycod.platform.common;

import com.esycod.platform.dashboard.DashboardMetricsRepository;
import com.esycod.platform.dashboard.DashboardMetricsRepository.DashboardMetricsSnapshot;
import com.esycod.platform.dashboard.DashboardMetricsRepository.PendingQaBatchDto;
import com.esycod.platform.security.ElectronicSignatureDto;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/dashboard")
public class DashboardSummaryController {

    private final DashboardMetricsRepository dashboardMetricsRepository;

    public DashboardSummaryController(DashboardMetricsRepository dashboardMetricsRepository) {
        this.dashboardMetricsRepository = dashboardMetricsRepository;
    }

    @GetMapping("/summary")
    public DashboardSummaryDto summary() {
        DashboardMetricsSnapshot m = dashboardMetricsRepository.loadMetrics();
        return new DashboardSummaryDto(
                m.manufacturers(),
                m.categories(),
                m.productTypes(),
                m.uoms(),
                m.products(),
                m.users(),
                m.totalBatches(),
                m.totalBatches(),
                m.batchesForProduction(),
                m.batchesForQa(),
                m.batchesApproved(),
                m.batchesVerified(),
                m.batchesScrapped(),
                m.activeChecklists(),
                m.totalAuditEvents(),
                m.auditEventsLast24h(),
                m.totalPrintEvents(),
                m.reprintEvents(),
                m.verificationsLast24h(),
                m.totalMatchedVerifications(),
                m.totalFailedVerifications(),
                m.totalElectronicSignatures(),
                m.pendingQaQueue(),
                m.recentSignatures()
        );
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
            long batchesVerified,
            long batchesScrapped,
            long activeChecklists,
            long totalAuditEvents,
            long auditEventsLast24h,
            long totalPrintEvents,
            long reprintEvents,
            long verificationsLast24h,
            long totalMatchedVerifications,
            long totalFailedVerifications,
            long totalElectronicSignatures,
            List<PendingQaBatchDto> pendingQaQueue,
            List<ElectronicSignatureDto> recentSignatures
    ) {
    }
}
