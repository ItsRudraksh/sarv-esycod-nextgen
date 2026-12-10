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
import java.util.Locale;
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
@RequestMapping("/api/v1/uoms")
public class UomController {

    private final UomRepository uomRepository;
    private final AuditService auditService;

    public UomController(UomRepository uomRepository, AuditService auditService) {
        this.uomRepository = uomRepository;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<UomDto> list() {
        return uomRepository.findAllByOrderByCodeAsc().stream()
                .map(UomDto::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public UomDto create(
            @Valid @RequestBody UomRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Uom uom = new Uom();
        uom.setCode(TextSanitizer.requireNonBlankPlainText(req.code(), "code").toUpperCase(Locale.ROOT));
        uom.setDescription(TextSanitizer.requirePlainText(req.description()));
        uom.setRemarks(TextSanitizer.requirePlainText(req.remarks()));
        if (req.isActive() != null) {
            uom.setActive(req.isActive());
        }
        uom.setCreatedBy(actor.getId());
        uom.setUpdatedBy(actor.getId());

        Uom saved = uomRepository.save(uom);
        UomDto dto = UomDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "UOM", String.valueOf(saved.getId()), "CREATE",
                null, dto, request
        );
        return dto;
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public UomDto update(
            @PathVariable Long id,
            @Valid @RequestBody UomRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Uom uom = uomRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("UOM not found: " + id));
        UomDto before = UomDto.from(uom);

        uom.setCode(TextSanitizer.requireNonBlankPlainText(req.code(), "code").toUpperCase(Locale.ROOT));
        uom.setDescription(TextSanitizer.requirePlainText(req.description()));
        uom.setRemarks(TextSanitizer.requirePlainText(req.remarks()));
        if (req.isActive() != null) {
            uom.setActive(req.isActive());
        }
        uom.setUpdatedBy(actor.getId());

        Uom saved = uomRepository.save(uom);
        UomDto after = UomDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "UOM", String.valueOf(saved.getId()), "UPDATE",
                before, after, request
        );
        return after;
    }

    public record UomRequest(
            @NotBlank @Size(max = 16) String code,
            @Size(max = 150) String description,
            String remarks,
            Boolean isActive
    ) {
    }

    public record UomDto(
            Long id,
            String code,
            String description,
            String remarks,
            boolean isActive,
            Instant createdAt,
            Instant updatedAt,
            Long version
    ) {
        public static UomDto from(Uom u) {
            return new UomDto(
                    u.getId(),
                    u.getCode(),
                    u.getDescription(),
                    u.getRemarks(),
                    u.isActive(),
                    u.getCreatedAt(),
                    u.getUpdatedAt(),
                    u.getVersion()
            );
        }
    }
}
