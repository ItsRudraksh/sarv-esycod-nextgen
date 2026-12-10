package com.esycod.platform.masterdata;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.common.TextSanitizer;
import com.esycod.platform.org.Manufacturer;
import com.esycod.platform.org.ManufacturerRepository;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {

    private final ProductRepository productRepository;
    private final ProductTypeRepository productTypeRepository;
    private final CategoryRepository categoryRepository;
    private final UomRepository uomRepository;
    private final ManufacturerRepository manufacturerRepository;
    private final UpicGenerator upicGenerator;
    private final AuditService auditService;

    public ProductController(
            ProductRepository productRepository,
            ProductTypeRepository productTypeRepository,
            CategoryRepository categoryRepository,
            UomRepository uomRepository,
            ManufacturerRepository manufacturerRepository,
            UpicGenerator upicGenerator,
            AuditService auditService
    ) {
        this.productRepository = productRepository;
        this.productTypeRepository = productTypeRepository;
        this.categoryRepository = categoryRepository;
        this.uomRepository = uomRepository;
        this.manufacturerRepository = manufacturerRepository;
        this.upicGenerator = upicGenerator;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<ProductDto> list(@RequestParam(name = "q", required = false) String q) {
        List<Product> products = (q != null && !q.isBlank())
                ? productRepository.search(q.trim())
                : productRepository.findAllByOrderByNameAsc();
        return products.stream().map(ProductDto::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public ProductDto create(
            @Valid @RequestBody ProductRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Product product = new Product();
        applyRequest(product, req, true);
        product.setCreatedBy(actor.getId());
        product.setUpdatedBy(actor.getId());

        Product saved = productRepository.save(product);
        ProductDto dto = ProductDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "PRODUCT", String.valueOf(saved.getId()), "CREATE",
                null, dto, request
        );
        return dto;
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.isManagerOrAdmin(authentication)")
    @Transactional
    public ProductDto update(
            @PathVariable Long id,
            @Valid @RequestBody ProductRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Product not found: " + id));
        ProductDto before = ProductDto.from(product);

        applyRequest(product, req, false);
        product.setUpdatedBy(actor.getId());

        Product saved = productRepository.save(product);
        ProductDto after = ProductDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "PRODUCT", String.valueOf(saved.getId()), "UPDATE",
                before, after, request
        );
        return after;
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("@perm.canApproveProduct(authentication)")
    @Transactional
    public ProductDto approve(
            @PathVariable Long id,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Product not found: " + id));
        ProductDto before = ProductDto.from(product);

        product.setApprovedBy(actor.getId());
        product.setApprovedOn(Instant.now());
        product.setUpdatedBy(actor.getId());

        Product saved = productRepository.save(product);
        ProductDto after = ProductDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "PRODUCT", String.valueOf(saved.getId()), "APPROVE",
                before, after, request
        );
        return after;
    }

    private void applyRequest(Product product, ProductRequest req, boolean isCreate) {
        ProductType productType = productTypeRepository.findById(req.typeId())
                .orElseThrow(() -> new EntityNotFoundException("Product type not found: " + req.typeId()));
        Category category = categoryRepository.findById(req.categoryId())
                .orElseThrow(() -> new EntityNotFoundException("Category not found: " + req.categoryId()));
        Uom uom = uomRepository.findById(req.uomId())
                .orElseThrow(() -> new EntityNotFoundException("UOM not found: " + req.uomId()));
        Manufacturer manufacturer = manufacturerRepository.findById(req.manufacturerId())
                .orElseThrow(() -> new EntityNotFoundException("Manufacturer not found: " + req.manufacturerId()));

        product.setCode(TextSanitizer.requireNonBlankPlainText(req.code(), "code"));
        product.setName(TextSanitizer.requireNonBlankPlainText(req.name(), "name"));
        product.setProductType(productType);
        product.setCategory(category);
        product.setUom(uom);
        product.setManufacturer(manufacturer);

        if (req.upic() != null && !req.upic().isBlank()) {
            String sanitizedUpic = TextSanitizer.requireNonBlankPlainText(req.upic(), "upic");
            product.setUpic(UpicGenerator.normalizeAndValidate(sanitizedUpic));
        } else if (isCreate || product.getUpic() == null || product.getUpic().isBlank()) {
            product.setUpic(upicGenerator.generateUnique(manufacturer.getGs1CompanyPrefix()));
        }

        product.setCasNo(TextSanitizer.requirePlainText(req.casNo()));
        product.setNdcNo(TextSanitizer.requirePlainText(req.ndcNo()));
        product.setDrugLicNo(TextSanitizer.requirePlainText(req.drugLicNo()));
        product.setMarket(TextSanitizer.requirePlainText(req.market()));
        product.setRevisionNo(TextSanitizer.requirePlainText(req.revisionNo()));
        product.setStorage(TextSanitizer.requireNonBlankPlainText(req.storage(), "storage"));
        product.setRemarks(TextSanitizer.requirePlainText(req.remarks()));
    }

    public record ProductRequest(
            @NotBlank @Size(max = 64) String code,
            @NotBlank @Size(max = 255) String name,
            @NotNull Long typeId,
            @NotNull Long categoryId,
            @NotNull Long uomId,
            @NotNull Long manufacturerId,
            @Size(max = 19) String upic,
            @Size(max = 64) String casNo,
            @Size(max = 64) String ndcNo,
            @Size(max = 100) String drugLicNo,
            @Size(max = 100) String market,
            @Size(max = 32) String revisionNo,
            @NotBlank String storage,
            String remarks
    ) {
    }

    public record ProductDto(
            Long id,
            String code,
            String name,
            Long typeId,
            String typeName,
            String brandName,
            Long categoryId,
            String categoryName,
            Long uomId,
            String uomCode,
            Long manufacturerId,
            String manufacturerName,
            String upic,
            String casNo,
            String ndcNo,
            String drugLicNo,
            String market,
            String revisionNo,
            String storage,
            String remarks,
            Long approvedBy,
            Instant approvedOn,
            Instant createdAt,
            Instant updatedAt,
            Long version
    ) {
        public static ProductDto from(Product p) {
            return new ProductDto(
                    p.getId(),
                    p.getCode(),
                    p.getName(),
                    p.getProductType().getId(),
                    p.getProductType().getName(),
                    p.getProductType().getBrandName(),
                    p.getCategory().getId(),
                    p.getCategory().getName(),
                    p.getUom().getId(),
                    p.getUom().getCode(),
                    p.getManufacturer().getId(),
                    p.getManufacturer().getName(),
                    p.getUpic(),
                    p.getCasNo(),
                    p.getNdcNo(),
                    p.getDrugLicNo(),
                    p.getMarket(),
                    p.getRevisionNo(),
                    p.getStorage(),
                    p.getRemarks(),
                    p.getApprovedBy(),
                    p.getApprovedOn(),
                    p.getCreatedAt(),
                    p.getUpdatedAt(),
                    p.getVersion()
            );
        }
    }
}
