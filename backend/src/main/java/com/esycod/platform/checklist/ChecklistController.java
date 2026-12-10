package com.esycod.platform.checklist;

import com.esycod.platform.checklist.ChecklistDtos.BatchChecklistDto;
import com.esycod.platform.checklist.ChecklistDtos.BatchChecklistSaveRequest;
import com.esycod.platform.checklist.ChecklistDtos.ChecklistDto;
import com.esycod.platform.checklist.ChecklistDtos.ChecklistRequest;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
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
@RequestMapping("/api/v1")
public class ChecklistController {

    private final ChecklistService checklistService;

    public ChecklistController(ChecklistService checklistService) {
        this.checklistService = checklistService;
    }

    @GetMapping("/checklists")
    public List<ChecklistDto> list(@RequestParam(name = "activeOnly", defaultValue = "false") boolean activeOnly) {
        return checklistService.list(activeOnly);
    }

    @PostMapping("/checklists")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.canAddChecklist(authentication)")
    public ChecklistDto create(
            @Valid @RequestBody ChecklistRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        return checklistService.create(req, actor, request);
    }

    @PutMapping("/checklists/{id}")
    @PreAuthorize("@perm.canAddChecklist(authentication)")
    public ChecklistDto update(
            @PathVariable Long id,
            @Valid @RequestBody ChecklistRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        return checklistService.update(id, req, actor, request);
    }

    @GetMapping("/batches/{batchId}/checklists")
    public List<BatchChecklistDto> getBatchChecklists(@PathVariable Long batchId) {
        return checklistService.getBatchChecklists(batchId);
    }

    @PutMapping("/batches/{batchId}/checklists")
    @PreAuthorize("@perm.canApproveBatchQa(authentication)")
    public List<BatchChecklistDto> saveBatchChecklists(
            @PathVariable Long batchId,
            @Valid @RequestBody BatchChecklistSaveRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        return checklistService.saveBatchChecklists(batchId, req, actor, request);
    }
}
