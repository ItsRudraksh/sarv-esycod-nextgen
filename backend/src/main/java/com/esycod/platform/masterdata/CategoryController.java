package com.esycod.platform.masterdata;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.common.TextSanitizer;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/categories")
public class CategoryController {

    private final CategoryRepository categoryRepository;
    private final AuditService auditService;

    public CategoryController(CategoryRepository categoryRepository, AuditService auditService) {
        this.categoryRepository = categoryRepository;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<CategoryDto> list() {
        return categoryRepository.findAllByOrderByNameAsc().stream()
                .map(CategoryDto::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public CategoryDto create(
            @Valid @RequestBody CategoryRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Category category = new Category();
        category.setName(TextSanitizer.requireNonBlankPlainText(req.name(), "name"));
        category.setRemarks(TextSanitizer.requirePlainText(req.remarks()));
        category.setCreatedBy(actor.getId());
        category.setUpdatedBy(actor.getId());

        Category saved = categoryRepository.save(category);
        CategoryDto dto = CategoryDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "CATEGORY", String.valueOf(saved.getId()), "CREATE",
                null, dto, request
        );
        return dto;
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public CategoryDto update(
            @PathVariable Long id,
            @Valid @RequestBody CategoryRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Category not found: " + id));
        CategoryDto before = CategoryDto.from(category);

        category.setName(TextSanitizer.requireNonBlankPlainText(req.name(), "name"));
        category.setRemarks(TextSanitizer.requirePlainText(req.remarks()));
        category.setUpdatedBy(actor.getId());

        Category saved = categoryRepository.save(category);
        CategoryDto after = CategoryDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "CATEGORY", String.valueOf(saved.getId()), "UPDATE",
                before, after, request
        );
        return after;
    }

    public record CategoryRequest(
            @NotBlank @Size(max = 150) String name,
            String remarks
    ) {
    }

    public record CategoryDto(
            Long id,
            String name,
            String remarks,
            Long approvedBy,
            Instant approvedOn,
            Instant createdAt,
            Instant updatedAt,
            Long version
    ) {
        public static CategoryDto from(Category c) {
            return new CategoryDto(
                    c.getId(),
                    c.getName(),
                    c.getRemarks(),
                    c.getApprovedBy(),
                    c.getApprovedOn(),
                    c.getCreatedAt(),
                    c.getUpdatedAt(),
                    c.getVersion()
            );
        }
    }
}
