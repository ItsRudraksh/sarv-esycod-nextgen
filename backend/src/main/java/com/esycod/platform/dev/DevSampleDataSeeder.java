package com.esycod.platform.dev;

import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchContainer;
import com.esycod.platform.batch.BatchContainerRepository;
import com.esycod.platform.batch.BatchRepository;
import com.esycod.platform.batch.BatchStatus;
import com.esycod.platform.batch.SsccGenerator;
import com.esycod.platform.masterdata.Category;
import com.esycod.platform.masterdata.CategoryRepository;
import com.esycod.platform.masterdata.Product;
import com.esycod.platform.masterdata.ProductRepository;
import com.esycod.platform.masterdata.ProductType;
import com.esycod.platform.masterdata.ProductTypeRepository;
import com.esycod.platform.masterdata.Uom;
import com.esycod.platform.masterdata.UomRepository;
import com.esycod.platform.masterdata.UpicGenerator;
import com.esycod.platform.org.Manufacturer;
import com.esycod.platform.org.ManufacturerRepository;
import com.esycod.platform.org.UserAccount;
import com.esycod.platform.org.UserAccountRepository;
import com.esycod.platform.qr.Ed25519QrSigner;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Dev-only realistic dataset seeder covering all Phase 1–3 entities and all 5 batch lifecycle states.
 * Strictly gated to @Profile("dev") — never loaded in staging or production.
 */
@Component
@Profile("dev")
@Order(20)
public class DevSampleDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevSampleDataSeeder.class);

    private final ManufacturerRepository manufacturerRepository;
    private final UomRepository uomRepository;
    private final ProductTypeRepository productTypeRepository;
    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;
    private final BatchRepository batchRepository;
    private final BatchContainerRepository batchContainerRepository;
    private final UserAccountRepository userAccountRepository;
    private final UpicGenerator upicGenerator;
    private final SsccGenerator ssccGenerator;
    private final Ed25519QrSigner ed25519QrSigner;

    public DevSampleDataSeeder(
            ManufacturerRepository manufacturerRepository,
            UomRepository uomRepository,
            ProductTypeRepository productTypeRepository,
            CategoryRepository categoryRepository,
            ProductRepository productRepository,
            BatchRepository batchRepository,
            BatchContainerRepository batchContainerRepository,
            UserAccountRepository userAccountRepository,
            UpicGenerator upicGenerator,
            SsccGenerator ssccGenerator,
            Ed25519QrSigner ed25519QrSigner
    ) {
        this.manufacturerRepository = manufacturerRepository;
        this.uomRepository = uomRepository;
        this.productTypeRepository = productTypeRepository;
        this.categoryRepository = categoryRepository;
        this.productRepository = productRepository;
        this.batchRepository = batchRepository;
        this.batchContainerRepository = batchContainerRepository;
        this.userAccountRepository = userAccountRepository;
        this.upicGenerator = upicGenerator;
        this.ssccGenerator = ssccGenerator;
        this.ed25519QrSigner = ed25519QrSigner;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        Map<String, Object> summary = ensureSeeded();
        log.info("Dev sample dataset ready: {}", summary);
    }

    @Transactional
    public Map<String, Object> ensureSeeded() {
        UserAccount admin = userAccountRepository.findByEmailIgnoreCase("itsupport@sarvbiolabs.com").orElse(null);
        UserAccount qa = userAccountRepository.findByEmailIgnoreCase("qa@sarvbiolabs.com").orElse(admin);
        UserAccount prod = userAccountRepository.findByEmailIgnoreCase("production@sarvbiolabs.com").orElse(admin);
        Long adminId = admin != null ? admin.getId() : 1L;
        Long qaId = qa != null ? qa.getId() : adminId;
        Long prodId = prod != null ? prod.getId() : adminId;

        Manufacturer primaryMfg = manufacturerRepository.findAll().stream().findFirst()
                .orElseThrow(() -> new IllegalStateException("Primary manufacturer must exist before dev seeding."));

        Uom kgs = uomRepository.findAll().stream()
                .filter(u -> "KGS".equalsIgnoreCase(u.getCode()) || "KG".equalsIgnoreCase(u.getCode()))
                .findFirst()
                .orElseGet(() -> uomRepository.findAll().stream().findFirst().orElseGet(() -> {
                    Uom u = new Uom();
                    u.setCode("KGS");
                    u.setDescription("Kilograms");
                    u.setRemarks("Seeded for ESYCOD NextGen Dev");
                    u.setActive(true);
                    u.setCreatedBy(adminId);
                    u.setUpdatedBy(adminId);
                    return uomRepository.save(u);
                }));

        ProductType apiType = productTypeRepository.findAll().stream().findFirst().orElseGet(() -> {
            ProductType pt = new ProductType();
            pt.setName("API");
            pt.setBrandName("Sarv Biolabs API");
            pt.setRemarks("Seeded Active Pharmaceutical Ingredient type");
            pt.setCreatedBy(adminId);
            pt.setUpdatedBy(adminId);
            return productTypeRepository.save(pt);
        });

        Category defaultCategory = categoryRepository.findAll().stream().findFirst().orElseGet(() -> {
            Category cat = new Category();
            cat.setName("Active Pharmaceutical Ingredient");
            cat.setRemarks("Seeded primary API category");
            cat.setApprovedBy(qaId);
            cat.setApprovedOn(Instant.now());
            cat.setCreatedBy(adminId);
            cat.setUpdatedBy(adminId);
            return categoryRepository.save(cat);
        });

        String gs1Prefix = primaryMfg.getGs1CompanyPrefix() != null && !primaryMfg.getGs1CompanyPrefix().isBlank()
                ? primaryMfg.getGs1CompanyPrefix()
                : "8901234";

        // 1. Seed 4 realistic Sarv Biolabs API products (3 Approved + 1 Draft)
        Product colchicine = ensureProduct(
                "SB-COL-01", "Colchicine IP/BP", "64-86-8", "2-8°C (Protected from light)",
                primaryMfg, apiType, defaultCategory, kgs, gs1Prefix, adminId, qaId, true);
        Product thiocolchicoside = ensureProduct(
                "SB-THI-02", "Thiocolchicoside IP", "602-41-5", "15-25°C Controlled Room Temp",
                primaryMfg, apiType, defaultCategory, kgs, gs1Prefix, adminId, qaId, true);
        Product sennosides = ensureProduct(
                "SB-SEN-03", "Calcium Sennosides 20%", "52730-36-6", "Store below 25°C in dry place",
                primaryMfg, apiType, defaultCategory, kgs, gs1Prefix, adminId, qaId, true);
        ensureProduct(
                "SB-RES-04", "Reserpine USP (Draft)", "50-55-5", "Store below 25°C",
                primaryMfg, apiType, defaultCategory, kgs, gs1Prefix, adminId, null, false);

        // 2. Seed 5 Batches covering ALL 5 lifecycle states (1..5)
        ensureBatchWithContainers("SB26-DEV-P1", colchicine, kgs, gs1Prefix, BatchStatus.FOR_PRODUCTION,
                new BigDecimal("50.000"), prodId, null, null, null, null);
        ensureBatchWithContainers("SB26-DEV-QA2", thiocolchicoside, kgs, gs1Prefix, BatchStatus.FOR_QA,
                new BigDecimal("75.000"), prodId, qaId, null, null, null);
        ensureBatchWithContainers("SB26-DEV-AP3", colchicine, kgs, gs1Prefix, BatchStatus.APPROVED,
                new BigDecimal("100.000"), prodId, qaId, null, null, null);
        ensureBatchWithContainers("SB26-DEV-VR4", sennosides, kgs, gs1Prefix, BatchStatus.VERIFIED,
                new BigDecimal("125.000"), prodId, qaId, qaId, null, null);
        ensureBatchWithContainers("SB26-DEV-SC5", thiocolchicoside, kgs, gs1Prefix, BatchStatus.SCRAPPED,
                new BigDecimal("40.000"), prodId, null, null, qaId,
                "Moisture excursion during stability hold (DEV seed)");

        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("manufacturers", manufacturerRepository.count());
        counts.put("products", productRepository.count());
        counts.put("batches", batchRepository.count());
        counts.put("containers", batchContainerRepository.count());
        counts.put("users", userAccountRepository.count());
        return counts;
    }

    private Product ensureProduct(
            String code,
            String name,
            String casNo,
            String storage,
            Manufacturer mfg,
            ProductType type,
            Category category,
            Uom uom,
            String gs1Prefix,
            Long createdBy,
            Long approvedBy,
            boolean approved
    ) {
        return productRepository.findAll().stream()
                .filter(p -> code.equalsIgnoreCase(p.getCode()))
                .findFirst()
                .orElseGet(() -> {
                    Product p = new Product();
                    p.setCode(code);
                    p.setName(name);
                    p.setCasNo(casNo);
                    p.setDrugLicNo(mfg.getDrugLicenseNo());
                    p.setMarket("Domestic & Export");
                    p.setRevisionNo("01");
                    p.setStorage(storage);
                    p.setRemarks("Seeded for ESYCOD NextGen Dev E2E");
                    p.setManufacturer(mfg);
                    p.setProductType(type);
                    p.setCategory(category);
                    p.setUom(uom);
                    p.setUpic(upicGenerator.generateUnique(gs1Prefix, productRepository::existsByUpic));
                    p.setCreatedBy(createdBy);
                    p.setUpdatedBy(createdBy);
                    if (approved && approvedBy != null) {
                        p.setApprovedBy(approvedBy);
                        p.setApprovedOn(Instant.now());
                    }
                    return productRepository.save(p);
                });
    }

    private void ensureBatchWithContainers(
            String batchNo,
            Product product,
            Uom uom,
            String gs1Prefix,
            short status,
            BigDecimal batchSize,
            Long prodId,
            Long qaId,
            Long verifiedBy,
            Long scrappedBy,
            String scrapReason
    ) {
        if (batchRepository.existsByBatchNoIgnoreCase(batchNo)) {
            // Re-sign existing dev containers if their stored signature came from an older ephemeral keypair
            batchRepository.findAll().stream()
                    .filter(existing -> batchNo.equalsIgnoreCase(existing.getBatchNo()))
                    .findFirst()
                    .ifPresent(existing -> {
                        List<BatchContainer> existingContainers = batchContainerRepository.findByBatchIdOrderByIdAsc(existing.getId());
                        boolean changed = false;
                        for (BatchContainer c : existingContainers) {
                            if (c.getQrSignatureB64url() != null && !c.getQrSignatureB64url().isBlank()) {
                                String canonical = ed25519QrSigner.buildCanonicalPayload(existing, c);
                                if (!ed25519QrSigner.verify(canonical, c.getQrSignatureB64url())) {
                                    c.setQrSignatureB64url(ed25519QrSigner.signPayload(canonical));
                                    c.setQrKeyId(ed25519QrSigner.getKeyId());
                                    changed = true;
                                }
                            }
                        }
                        if (changed) {
                            batchContainerRepository.saveAll(existingContainers);
                            log.info("Re-signed stale dev containers for batch {} with active dev Ed25519 key.", batchNo);
                        }
                    });
            return;
        }
        LocalDate today = LocalDate.now();
        Batch b = new Batch();
        b.setProduct(product);
        b.setBatchNo(batchNo);
        b.setLot(false);
        b.setMfgDate(today.minusDays(15));
        b.setExpiryDate(today.plusYears(2));
        b.setBatchSize(batchSize);
        b.setBalanceNo("SB-BAL-04");
        b.setLeastCount(new BigDecimal("0.0100"));
        b.setUomPrecision((short) 3);
        b.setControlledRoom(true);
        b.setStorageCondition(product.getStorage());
        b.setSaleorderNo("SO-2026-" + batchNo.substring(batchNo.length() - 3));
        b.setCustomerName("Sarv Clinical QA Distribution");
        b.setTotalDispatchQty(batchSize);
        b.setSpecimenCopy(status == BatchStatus.FOR_QA);
        b.setLabelCopy(1);
        b.setOuterLabel(true);
        b.setStatus(status);
        b.setRemarks("Dev seeded batch for state " + status);
        b.setCreatedBy(prodId);
        b.setUpdatedBy(qaId != null ? qaId : prodId);

        Instant now = Instant.now();
        if (status >= BatchStatus.FOR_QA && status != BatchStatus.SCRAPPED) {
            b.setProdApprovedBy(prodId);
            b.setProdApprovedAt(now.minusSeconds(7200));
        }
        if (status == BatchStatus.APPROVED || status == BatchStatus.VERIFIED) {
            b.setQaApprovedBy(qaId);
            b.setQaApprovedAt(now.minusSeconds(3600));
        }
        if (status == BatchStatus.VERIFIED) {
            b.setVerifiedBy(verifiedBy != null ? verifiedBy : qaId);
            b.setVerifiedAt(now.minusSeconds(1800));
        }
        if (status == BatchStatus.SCRAPPED) {
            b.setScrappedBy(scrappedBy != null ? scrappedBy : qaId);
            b.setScrappedAt(now.minusSeconds(1800));
            b.setScrapReason(scrapReason);
        }

        Batch saved = batchRepository.save(b);

        boolean signContainers = (status == BatchStatus.APPROVED || status == BatchStatus.VERIFIED || status == BatchStatus.SCRAPPED);
        int count = (status == BatchStatus.APPROVED) ? 3 : (status == BatchStatus.SCRAPPED ? 1 : 2);

        for (int i = 1; i <= count; i++) {
            BatchContainer c = new BatchContainer();
            c.setBatch(saved);
            c.setContainerType((short) 1);
            c.setSealNo("SEAL-" + batchNo + "-0" + i);
            c.setUom(uom);
            c.setContainerNo(String.format("DRUM-%02d", i));
            c.setContainerSize("25 KG HDPE");
            c.setContainerArNo("AR-2026-" + batchNo + "-0" + i);
            c.setTareWeight(new BigDecimal("2.500"));
            c.setGrossWeight(new BigDecimal("27.500"));
            c.setNetWeight(new BigDecimal("25.000"));
            if (status >= BatchStatus.FOR_QA) {
                c.setGrossWeightQa(new BigDecimal("27.500"));
            }
            c.setInnerBag("Double LDPE");
            c.setOuterBag("HDPE Tamper-Evident");
            c.setSscc(ssccGenerator.generateUnique(gs1Prefix, sscc -> batchContainerRepository.findBySscc(sscc).isPresent()));
            c.setCreatedBy(prodId);
            c.setUpdatedBy(qaId != null ? qaId : prodId);

            boolean scrapThis = (status == BatchStatus.SCRAPPED) || (status == BatchStatus.APPROVED && i == 3);
            c.setScrapped(scrapThis);
            if (scrapThis) {
                c.setScrapReason(status == BatchStatus.SCRAPPED ? scrapReason : "Damaged outer rim during QC (DEV seed)");
                c.setApproved(false);
            } else {
                c.setApproved(status == BatchStatus.APPROVED || status == BatchStatus.VERIFIED);
            }

            if (signContainers) {
                String canonical = ed25519QrSigner.buildCanonicalPayload(saved, c);
                c.setQrSignatureB64url(ed25519QrSigner.signPayload(canonical));
                c.setQrKeyId(ed25519QrSigner.getKeyId());
            }
            batchContainerRepository.save(c);
        }
    }
}
