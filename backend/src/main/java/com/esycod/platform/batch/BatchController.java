package com.esycod.platform.batch;

import com.esycod.platform.batch.BatchDtos.BatchDetailDto;
import com.esycod.platform.batch.BatchDtos.BatchSummaryDto;
import com.esycod.platform.batch.BatchDtos.CreateUpdateBatchRequest;
import com.esycod.platform.batch.BatchDtos.ESignTransitionRequest;
import com.esycod.platform.batch.BatchDtos.QaContainerUpdateRequest;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/batches")
public class BatchController {

    private final BatchService batchService;

    public BatchController(BatchService batchService) {
        this.batchService = batchService;
    }

    @GetMapping
    public List<BatchSummaryDto> list(
            @RequestParam(name = "status", required = false) Short status,
            @RequestParam(name = "productId", required = false) Long productId,
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "fromDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(name = "toDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate
    ) {
        return batchService.list(status, productId, q, fromDate, toDate);
    }

    @GetMapping("/{id}")
    public BatchDetailDto getById(@PathVariable Long id) {
        return batchService.getById(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.canManageBatch(authentication)")
    public BatchDetailDto create(
            @Valid @RequestBody CreateUpdateBatchRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        return batchService.create(req, actor, request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.canManageBatch(authentication)")
    public BatchDetailDto update(
            @PathVariable Long id,
            @Valid @RequestBody CreateUpdateBatchRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        return batchService.update(id, req, actor, request);
    }

    @PostMapping("/{id}/submit-qa")
    @PreAuthorize("@perm.canManageBatch(authentication)")
    public BatchDetailDto submitQa(
            @PathVariable Long id,
            @Valid @RequestBody ESignTransitionRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        return batchService.submitForQa(id, req, actor, request);
    }

    @PutMapping("/{id}/qa-containers")
    @PreAuthorize("@perm.canApproveBatchQa(authentication)")
    public BatchDetailDto updateQaContainers(
            @PathVariable Long id,
            @Valid @RequestBody QaContainerUpdateRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        return batchService.updateQaContainers(id, req, actor, request);
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("@perm.canApproveBatchQa(authentication)")
    public BatchDetailDto approve(
            @PathVariable Long id,
            @Valid @RequestBody ESignTransitionRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        return batchService.approveQa(id, req, actor, request);
    }

    @PostMapping("/{id}/scrap")
    @PreAuthorize("@perm.canScrapBatch(authentication)")
    public BatchDetailDto scrap(
            @PathVariable Long id,
            @Valid @RequestBody ESignTransitionRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        return batchService.scrap(id, req, actor, request);
    }
}
