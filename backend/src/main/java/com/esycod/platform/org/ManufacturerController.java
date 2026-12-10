package com.esycod.platform.org;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.common.TextSanitizer;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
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
@RequestMapping("/api/v1/manufacturers")
public class ManufacturerController {

    private final ManufacturerRepository manufacturerRepository;
    private final AuditService auditService;

    public ManufacturerController(ManufacturerRepository manufacturerRepository, AuditService auditService) {
        this.manufacturerRepository = manufacturerRepository;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<ManufacturerDto> list() {
        return manufacturerRepository.findAllByOrderByNameAsc().stream()
                .map(ManufacturerDto::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public ManufacturerDto create(
            @Valid @RequestBody ManufacturerRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Manufacturer m = new Manufacturer();
        applyRequest(m, req);
        m.setCreatedBy(actor.getId());
        m.setUpdatedBy(actor.getId());
        Manufacturer saved = manufacturerRepository.save(m);
        ManufacturerDto dto = ManufacturerDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "MANUFACTURER", String.valueOf(saved.getId()), "CREATE",
                null, dto, request
        );
        return dto;
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public ManufacturerDto update(
            @PathVariable Long id,
            @Valid @RequestBody ManufacturerRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Manufacturer m = manufacturerRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Manufacturer not found: " + id));
        ManufacturerDto before = ManufacturerDto.from(m);

        applyRequest(m, req);
        m.setUpdatedBy(actor.getId());
        Manufacturer saved = manufacturerRepository.save(m);
        ManufacturerDto after = ManufacturerDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "MANUFACTURER", String.valueOf(saved.getId()), "UPDATE",
                before, after, request
        );
        return after;
    }

    private void applyRequest(Manufacturer m, ManufacturerRequest req) {
        m.setName(TextSanitizer.requireNonBlankPlainText(req.name(), "name"));
        m.setDrugLicenseNo(TextSanitizer.requireNonBlankPlainText(req.drugLicenseNo(), "drugLicenseNo"));
        m.setGstNo(TextSanitizer.requirePlainText(req.gstNo()));
        m.setGs1CompanyPrefix(TextSanitizer.requirePlainText(req.gs1CompanyPrefix()));
        String labelFormat = TextSanitizer.requirePlainText(req.labelFormatNo());
        m.setLabelFormatNo(labelFormat != null && !labelFormat.isEmpty() ? labelFormat : "Format No: F/QA/058/02-02");
        m.setPackingFormatNo(TextSanitizer.requirePlainText(req.packingFormatNo()));
        m.setChecklistFormatNo(TextSanitizer.requirePlainText(req.checklistFormatNo()));
        m.setAddress(TextSanitizer.requireNonBlankPlainText(req.address(), "address"));
        m.setContactNo(TextSanitizer.requirePlainText(req.contactNo()));
        m.setEmail(TextSanitizer.requirePlainText(req.email()));
        m.setWebsite(TextSanitizer.requirePlainText(req.website()));
        m.setRemarks(TextSanitizer.requirePlainText(req.remarks()));
        if (req.isActive() != null) {
            m.setActive(req.isActive());
        }
    }

    public record ManufacturerRequest(
            @NotBlank @Size(max = 200) String name,
            @NotBlank @Size(max = 100) String drugLicenseNo,
            @Size(max = 32) String gstNo,
            @Size(max = 32) String gs1CompanyPrefix,
            @Size(max = 64) String labelFormatNo,
            @Size(max = 64) String packingFormatNo,
            @Size(max = 64) String checklistFormatNo,
            @NotBlank String address,
            @Size(max = 50) String contactNo,
            @Email @Size(max = 255) String email,
            @Size(max = 255) String website,
            String remarks,
            Boolean isActive
    ) {
    }

    public record ManufacturerDto(
            Long id,
            String name,
            String drugLicenseNo,
            String gstNo,
            String gs1CompanyPrefix,
            String labelFormatNo,
            String packingFormatNo,
            String checklistFormatNo,
            String address,
            String contactNo,
            String email,
            String website,
            String remarks,
            boolean isActive,
            Instant createdAt,
            Instant updatedAt,
            Long version
    ) {
        public static ManufacturerDto from(Manufacturer m) {
            return new ManufacturerDto(
                    m.getId(),
                    m.getName(),
                    m.getDrugLicenseNo(),
                    m.getGstNo(),
                    m.getGs1CompanyPrefix(),
                    m.getLabelFormatNo(),
                    m.getPackingFormatNo(),
                    m.getChecklistFormatNo(),
                    m.getAddress(),
                    m.getContactNo(),
                    m.getEmail(),
                    m.getWebsite(),
                    m.getRemarks(),
                    m.isActive(),
                    m.getCreatedAt(),
                    m.getUpdatedAt(),
                    m.getVersion()
            );
        }
    }
}
