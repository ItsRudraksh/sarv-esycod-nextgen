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
@RequestMapping("/api/v1/product-types")
public class ProductTypeController {

    private final ProductTypeRepository productTypeRepository;
    private final AuditService auditService;

    public ProductTypeController(ProductTypeRepository productTypeRepository, AuditService auditService) {
        this.productTypeRepository = productTypeRepository;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<ProductTypeDto> list() {
        return productTypeRepository.findAllByOrderByNameAsc().stream()
                .map(ProductTypeDto::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public ProductTypeDto create(
            @Valid @RequestBody ProductTypeRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        ProductType pt = new ProductType();
        pt.setName(TextSanitizer.requireNonBlankPlainText(req.name(), "name"));
        pt.setBrandName(TextSanitizer.requirePlainText(req.brandName()));
        pt.setRemarks(TextSanitizer.requirePlainText(req.remarks()));
        pt.setCreatedBy(actor.getId());
        pt.setUpdatedBy(actor.getId());

        ProductType saved = productTypeRepository.save(pt);
        ProductTypeDto dto = ProductTypeDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "PRODUCT_TYPE", String.valueOf(saved.getId()), "CREATE",
                null, dto, request
        );
        return dto;
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public ProductTypeDto update(
            @PathVariable Long id,
            @Valid @RequestBody ProductTypeRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        ProductType pt = productTypeRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Product type not found: " + id));
        ProductTypeDto before = ProductTypeDto.from(pt);

        pt.setName(TextSanitizer.requireNonBlankPlainText(req.name(), "name"));
        pt.setBrandName(TextSanitizer.requirePlainText(req.brandName()));
        pt.setRemarks(TextSanitizer.requirePlainText(req.remarks()));
        pt.setUpdatedBy(actor.getId());

        ProductType saved = productTypeRepository.save(pt);
        ProductTypeDto after = ProductTypeDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "PRODUCT_TYPE", String.valueOf(saved.getId()), "UPDATE",
                before, after, request
        );
        return after;
    }

    public record ProductTypeRequest(
            @NotBlank @Size(max = 150) String name,
            @Size(max = 150) String brandName,
            String remarks
    ) {
    }

    public record ProductTypeDto(
            Long id,
            String name,
            String brandName,
            String remarks,
            Instant createdAt,
            Instant updatedAt,
            Long version
    ) {
        public static ProductTypeDto from(ProductType pt) {
            return new ProductTypeDto(
                    pt.getId(),
                    pt.getName(),
                    pt.getBrandName(),
                    pt.getRemarks(),
                    pt.getCreatedAt(),
                    pt.getUpdatedAt(),
                    pt.getVersion()
            );
        }
    }
}
