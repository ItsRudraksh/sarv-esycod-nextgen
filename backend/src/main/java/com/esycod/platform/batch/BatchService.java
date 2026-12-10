package com.esycod.platform.batch;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.batch.BatchDtos.BatchContainerDto;
import com.esycod.platform.batch.BatchDtos.BatchDetailDto;
import com.esycod.platform.batch.BatchDtos.BatchSummaryDto;
import com.esycod.platform.batch.BatchDtos.ContainerInput;
import com.esycod.platform.batch.BatchDtos.CreateUpdateBatchRequest;
import com.esycod.platform.batch.BatchDtos.ESignTransitionRequest;
import com.esycod.platform.batch.BatchDtos.QaContainerItem;
import com.esycod.platform.batch.BatchDtos.QaContainerUpdateRequest;
import com.esycod.platform.batch.WeightPrecisionValidator.GwqDeviation;
import com.esycod.platform.checklist.ChecklistDtos.BatchChecklistDto;
import com.esycod.platform.checklist.ChecklistService;
import com.esycod.platform.common.TextSanitizer;
import com.esycod.platform.masterdata.Product;
import com.esycod.platform.masterdata.ProductRepository;
import com.esycod.platform.masterdata.Uom;
import com.esycod.platform.masterdata.UomRepository;
import com.esycod.platform.qr.Ed25519QrSigner;
import com.esycod.platform.security.ElectronicSignatureDto;
import com.esycod.platform.security.ElectronicSignatureService;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.persistence.EntityNotFoundException;
import jakarta.persistence.criteria.Predicate;
import jakarta.servlet.http.HttpServletRequest;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BatchService {

    private final BatchRepository batchRepository;
    private final BatchContainerRepository batchContainerRepository;
    private final ProductRepository productRepository;
    private final UomRepository uomRepository;
    private final SsccGenerator ssccGenerator;
    private final BatchStateMachine batchStateMachine;
    private final WeightPrecisionValidator weightPrecisionValidator;
    private final ChecklistService checklistService;
    private final ElectronicSignatureService electronicSignatureService;
    private final AuditService auditService;
    private final Ed25519QrSigner ed25519QrSigner;

    public BatchService(
            BatchRepository batchRepository,
            BatchContainerRepository batchContainerRepository,
            ProductRepository productRepository,
            UomRepository uomRepository,
            SsccGenerator ssccGenerator,
            BatchStateMachine batchStateMachine,
            WeightPrecisionValidator weightPrecisionValidator,
            ChecklistService checklistService,
            ElectronicSignatureService electronicSignatureService,
            AuditService auditService,
            Ed25519QrSigner ed25519QrSigner
    ) {
        this.batchRepository = batchRepository;
        this.batchContainerRepository = batchContainerRepository;
        this.productRepository = productRepository;
        this.uomRepository = uomRepository;
        this.ssccGenerator = ssccGenerator;
        this.batchStateMachine = batchStateMachine;
        this.weightPrecisionValidator = weightPrecisionValidator;
        this.checklistService = checklistService;
        this.electronicSignatureService = electronicSignatureService;
        this.auditService = auditService;
        this.ed25519QrSigner = ed25519QrSigner;
    }

    @Transactional(readOnly = true)
    public List<BatchSummaryDto> list(
            Short status,
            Long productId,
            String q,
            LocalDate fromDate,
            LocalDate toDate
    ) {
        Specification<Batch> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (productId != null) {
                predicates.add(cb.equal(root.get("product").get("id"), productId));
            }
            if (q != null && !q.isBlank()) {
                String pattern = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("batchNo")), pattern),
                        cb.like(cb.lower(root.get("product").get("name")), pattern),
                        cb.like(cb.lower(root.get("product").get("code")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("customerName"), "")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("saleorderNo"), "")), pattern)
                ));
            }
            if (fromDate != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("mfgDate"), fromDate));
            }
            if (toDate != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("mfgDate"), toDate));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };

        List<Batch> batches = batchRepository.findAll(
                spec, Sort.by(Sort.Direction.DESC, "createdAt", "id"));
        if (batches.isEmpty()) {
            return List.of();
        }

        List<Long> batchIds = batches.stream().map(Batch::getId).toList();
        List<BatchContainer> allContainers = batchContainerRepository.findByBatchIdIn(batchIds);
        Map<Long, Integer> totalCounts = new HashMap<>();
        Map<Long, Integer> approvedCounts = new HashMap<>();
        for (BatchContainer container : allContainers) {
            Long bId = container.getBatch().getId();
            totalCounts.merge(bId, 1, Integer::sum);
            if (container.isApproved() && !container.isScrapped()) {
                approvedCounts.merge(bId, 1, Integer::sum);
            }
        }

        return batches.stream()
                .map(b -> toSummaryDto(
                        b,
                        totalCounts.getOrDefault(b.getId(), 0),
                        approvedCounts.getOrDefault(b.getId(), 0)
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public BatchDetailDto getById(Long id) {
        Batch batch = batchRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + id));
        return toDetailDto(batch);
    }

    @Transactional
    public BatchDetailDto create(
            CreateUpdateBatchRequest req,
            EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        String batchNo = TextSanitizer.requireNonBlankPlainText(req.batchNo(), "batchNo");
        if (batchRepository.existsByBatchNoIgnoreCase(batchNo)) {
            throw new BatchConflictException("Batch number already exists: " + batchNo);
        }

        Batch batch = new Batch();
        applyBatchFields(batch, req, batchNo);
        batch.setStatus(BatchStatus.FOR_PRODUCTION);
        batch.setCreatedBy(actor.getId());
        batch.setUpdatedBy(actor.getId());

        Batch saved = batchRepository.save(batch);

        if (req.containers() != null && !req.containers().isEmpty()) {
            syncContainers(saved, req.containers(), List.of(), actor.getId());
        }

        BatchDetailDto detail = toDetailDto(saved);
        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "BATCH", String.valueOf(saved.getId()), "CREATE",
                null, detail, request
        );
        return detail;
    }

    @Transactional
    public BatchDetailDto update(
            Long id,
            CreateUpdateBatchRequest req,
            EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Batch batch = batchRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + id));
        batchStateMachine.assertWeightsMutable(batch);

        BatchDetailDto before = toDetailDto(batch);

        String batchNo = TextSanitizer.requireNonBlankPlainText(req.batchNo(), "batchNo");
        if (!batch.getBatchNo().equalsIgnoreCase(batchNo) && batchRepository.existsByBatchNoIgnoreCase(batchNo)) {
            throw new BatchConflictException("Batch number already exists: " + batchNo);
        }

        applyBatchFields(batch, req, batchNo);
        batch.setUpdatedBy(actor.getId());
        Batch saved = batchRepository.save(batch);

        if (req.containers() != null) {
            List<BatchContainer> existing = batchContainerRepository.findByBatchIdOrderByIdAsc(saved.getId());
            syncContainers(saved, req.containers(), existing, actor.getId());
        }

        BatchDetailDto after = toDetailDto(saved);
        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "BATCH", String.valueOf(saved.getId()), "UPDATE",
                before, after, request
        );
        return after;
    }

    @Transactional
    public BatchDetailDto submitForQa(
            Long id,
            ESignTransitionRequest req,
            EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Batch batch = batchRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + id));
        batchStateMachine.assertCanTransition(batch, BatchStatus.FOR_QA);

        List<BatchContainer> containers = batchContainerRepository.findByBatchIdOrderByIdAsc(id);
        long activeContainers = containers.stream().filter(c -> !c.isScrapped()).count();
        if (activeContainers == 0) {
            throw new BatchConflictException("At least one non-scrapped container is required before submitting to QA.");
        }

        BatchDetailDto before = toDetailDto(batch);

        batch.setStatus(BatchStatus.FOR_QA);
        batch.setProdApprovedBy(actor.getId());
        batch.setProdApprovedAt(Instant.now());
        batch.setUpdatedBy(actor.getId());
        Batch saved = batchRepository.save(batch);

        for (BatchContainer container : activeContainers) {
            String canonicalQr = ed25519QrSigner.buildCanonicalPayload(saved, container);
            String signature = ed25519QrSigner.signPayload(canonicalQr);
            container.setQrPayload(canonicalQr + "|SIG=" + signature);
            container.setQrSignatureB64url(signature);
            container.setQrKeyId(ed25519QrSigner.getKeyId());
        }
        batchContainerRepository.saveAll(activeContainers);

        Map<String, Object> canonicalPayload = buildCanonicalSnapshot(saved, containers);
        electronicSignatureService.signAndRecord(
                actor,
                req.password(),
                "BATCH",
                saved.getId(),
                "PROD_APPROVAL",
                req.meaning(),
                req.reason(),
                canonicalPayload,
                request
        );

        BatchDetailDto after = toDetailDto(saved);
        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "BATCH", String.valueOf(saved.getId()), "SUBMIT_QA",
                before, after, request
        );
        return after;
    }

    @Transactional
    public BatchDetailDto updateQaContainers(
            Long id,
            QaContainerUpdateRequest req,
            EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Batch batch = batchRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + id));
        batchStateMachine.assertInQaReview(batch);

        BatchDetailDto before = toDetailDto(batch);

        List<BatchContainer> existing = batchContainerRepository.findByBatchIdOrderByIdAsc(id);
        Map<Long, BatchContainer> byId = new HashMap<>();
        for (BatchContainer c : existing) {
            byId.put(c.getId(), c);
        }

        List<BatchContainer> modified = new ArrayList<>();
        for (QaContainerItem item : req.containers()) {
            BatchContainer container = byId.get(item.id());
            if (container == null) {
                throw new EntityNotFoundException(
                        "Container " + item.id() + " not found in batch " + id);
            }
            if (container.isScrapped()) {
                throw new BatchConflictException(
                        "Cannot update QA verification fields on scrapped container: " + container.getContainerNo());
            }

            BigDecimal validatedGwq = weightPrecisionValidator.validateQaGrossWeight(
                    container.getTareWeight(),
                    item.grossWeightQa(),
                    batch.getUomPrecision()
            );
            container.setGrossWeightQa(validatedGwq);

            if (item.sealNo() != null) {
                container.setSealNo(TextSanitizer.requirePlainText(item.sealNo()));
            }
            if (item.isApproved() != null) {
                container.setApproved(item.isApproved());
            }
            container.setUpdatedBy(actor.getId());
            modified.add(container);
        }

        batchContainerRepository.saveAll(modified);

        BatchDetailDto after = toDetailDto(batch);
        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "BATCH", String.valueOf(batch.getId()), "QA_CONTAINER_UPDATE",
                before, after, request
        );
        return after;
    }

    @Transactional
    public BatchDetailDto approveQa(
            Long id,
            ESignTransitionRequest req,
            EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Batch batch = batchRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + id));
        batchStateMachine.assertCanTransition(batch, BatchStatus.APPROVED);

        List<String> missingChecklists = checklistService.findMissingActiveChecklistNames(id);
        if (!missingChecklists.isEmpty()) {
            throw new BatchConflictException(
                    "All active QA checklists must be saved before approval. Missing: "
                            + String.join(", ", missingChecklists));
        }

        List<BatchContainer> containers = batchContainerRepository.findByBatchIdOrderByIdAsc(id);
        List<BatchContainer> activeContainers = containers.stream().filter(c -> !c.isScrapped()).toList();
        if (activeContainers.isEmpty()) {
            throw new BatchConflictException("Batch has no non-scrapped containers to approve.");
        }

        List<String> missingGwq = activeContainers.stream()
                .filter(c -> c.getGrossWeightQa() == null)
                .map(BatchContainer::getContainerNo)
                .toList();
        if (!missingGwq.isEmpty()) {
            throw new BatchConflictException(
                    "All non-scrapped containers must have QA gross weight recorded before approval. Missing: "
                            + String.join(", ", missingGwq));
        }

        BatchDetailDto before = toDetailDto(batch);

        batch.setStatus(BatchStatus.APPROVED);
        batch.setQaApprovedBy(actor.getId());
        batch.setQaApprovedAt(Instant.now());
        batch.setUpdatedBy(actor.getId());
        Batch saved = batchRepository.save(batch);

        for (BatchContainer container : activeContainers) {
            String canonicalQr = ed25519QrSigner.buildCanonicalPayload(saved, container);
            String signature = ed25519QrSigner.signPayload(canonicalQr);
            container.setQrPayload(canonicalQr + "|SIG=" + signature);
            container.setQrSignatureB64url(signature);
            container.setQrKeyId(ed25519QrSigner.getKeyId());
        }
        batchContainerRepository.saveAll(activeContainers);

        Map<String, Object> canonicalPayload = buildCanonicalSnapshot(saved, containers);
        electronicSignatureService.signAndRecord(
                actor,
                req.password(),
                "BATCH",
                saved.getId(),
                "QA_APPROVAL",
                req.meaning(),
                req.reason(),
                canonicalPayload,
                request
        );

        BatchDetailDto after = toDetailDto(saved);
        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "BATCH", String.valueOf(saved.getId()), "QA_APPROVE",
                before, after, request
        );
        return after;
    }

    @Transactional
    public BatchDetailDto scrap(
            Long id,
            ESignTransitionRequest req,
            EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Batch batch = batchRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + id));
        batchStateMachine.assertCanTransition(batch, BatchStatus.SCRAPPED);

        String scrapReason = TextSanitizer.requireNonBlankPlainText(req.reason(), "reason");

        BatchDetailDto before = toDetailDto(batch);

        batch.setStatus(BatchStatus.SCRAPPED);
        batch.setScrappedBy(actor.getId());
        batch.setScrappedAt(Instant.now());
        batch.setScrapReason(scrapReason);
        batch.setUpdatedBy(actor.getId());
        Batch saved = batchRepository.save(batch);

        List<BatchContainer> containers = batchContainerRepository.findByBatchIdOrderByIdAsc(id);
        Map<String, Object> canonicalPayload = buildCanonicalSnapshot(saved, containers);
        canonicalPayload.put("scrapReason", scrapReason);

        electronicSignatureService.signAndRecord(
                actor,
                req.password(),
                "BATCH",
                saved.getId(),
                "SCRAP",
                req.meaning(),
                scrapReason,
                canonicalPayload,
                request
        );

        BatchDetailDto after = toDetailDto(saved);
        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "BATCH", String.valueOf(saved.getId()), "SCRAP",
                before, after, request
        );
        return after;
    }

    private void applyBatchFields(Batch batch, CreateUpdateBatchRequest req, String sanitizedBatchNo) {
        Product product = productRepository.findById(req.productId())
                .orElseThrow(() -> new EntityNotFoundException("Product not found: " + req.productId()));

        short uomPrecision = req.uomPrecision() != null ? req.uomPrecision() : (short) 3;
        weightPrecisionValidator.validateUomPrecision(uomPrecision);

        if (req.batchSize() == null || req.batchSize().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("batchSize must be > 0.");
        }
        weightPrecisionValidator.validateScale(req.batchSize(), uomPrecision, "batchSize");

        if (req.leastCount() != null) {
            if (req.leastCount().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("leastCount must be >= 0.");
            }
            weightPrecisionValidator.validateScale(req.leastCount(), (short) 4, "leastCount");
        }
        if (req.totalDispatchQty() != null) {
            if (req.totalDispatchQty().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("totalDispatchQty must be >= 0.");
            }
            weightPrecisionValidator.validateScale(req.totalDispatchQty(), uomPrecision, "totalDispatchQty");
        }

        int labelCopy = req.labelCopy() != null ? req.labelCopy() : 1;
        if (labelCopy < 1) {
            throw new IllegalArgumentException("labelCopy must be >= 1.");
        }

        batch.setProduct(product);
        batch.setBatchNo(sanitizedBatchNo);
        batch.setLot(Boolean.TRUE.equals(req.isLot()));
        batch.setMfgDate(req.mfgDate());
        batch.setExpiryDate(req.expiryDate());
        batch.setRetestDate(req.retestDate());
        batch.setBatchSize(req.batchSize().setScale(uomPrecision, RoundingMode.HALF_UP));
        batch.setBalanceNo(TextSanitizer.requirePlainText(req.balanceNo()));
        batch.setLeastCount(req.leastCount());
        batch.setUomPrecision(uomPrecision);
        batch.setControlledRoom(Boolean.TRUE.equals(req.controlledRoom()));
        batch.setStorageCondition(TextSanitizer.requirePlainText(req.storageCondition()));
        batch.setSaleorderNo(TextSanitizer.requirePlainText(req.saleorderNo()));
        batch.setCustomerName(TextSanitizer.requirePlainText(req.customerName()));
        batch.setTotalDispatchQty(req.totalDispatchQty());
        batch.setSpecimenCopy(Boolean.TRUE.equals(req.specimenCopy()));
        batch.setLabelCopy(labelCopy);
        batch.setOuterLabel(Boolean.TRUE.equals(req.outerLabel()));
        batch.setRemarks(TextSanitizer.requirePlainText(req.remarks()));
    }

    private void syncContainers(
            Batch batch,
            List<ContainerInput> inputs,
            List<BatchContainer> existingContainers,
            Long actorId
    ) {
        Map<Long, BatchContainer> existingById = new HashMap<>();
        Map<String, BatchContainer> existingByNo = new HashMap<>();
        for (BatchContainer existing : existingContainers) {
            existingById.put(existing.getId(), existing);
            existingByNo.put(existing.getContainerNo().toUpperCase(Locale.ROOT), existing);
        }

        Set<String> seenContainerNos = new HashSet<>();
        Set<Long> retainedIds = new HashSet<>();
        List<BatchContainer> toSave = new ArrayList<>(inputs.size());
        String gs1Prefix = batch.getProduct().getManufacturer().getGs1CompanyPrefix();
        short uomPrecision = batch.getUomPrecision();

        for (ContainerInput input : inputs) {
            short containerType = ContainerType.requireValid(input.containerType());
            String containerNo = TextSanitizer.requireNonBlankPlainText(input.containerNo(), "containerNo");
            if (!seenContainerNos.add(containerNo.toUpperCase(Locale.ROOT))) {
                throw new BatchConflictException("Duplicate containerNo within batch: " + containerNo);
            }

            Uom uom = uomRepository.findById(input.uomId())
                    .orElseThrow(() -> new EntityNotFoundException("UOM not found: " + input.uomId()));

            BigDecimal netWeight = weightPrecisionValidator.validateAndCalculateNetWeight(
                    input.tareWeight(),
                    input.grossWeight(),
                    uomPrecision
            );

            BatchContainer entity = null;
            if (input.id() != null) {
                entity = existingById.get(input.id());
            }
            if (entity == null) {
                entity = existingByNo.get(containerNo.toUpperCase(Locale.ROOT));
            }
            if (entity == null) {
                entity = new BatchContainer();
                entity.setBatch(batch);
                entity.setCreatedBy(actorId);
            } else {
                retainedIds.add(entity.getId());
            }

            entity.setContainerType(containerType);
            entity.setSealNo(TextSanitizer.requirePlainText(input.sealNo()));
            entity.setUom(uom);
            entity.setContainerNo(containerNo);
            entity.setContainerSize(TextSanitizer.requirePlainText(input.containerSize()));
            entity.setContainerArNo(TextSanitizer.requirePlainText(input.containerArNo()));
            entity.setTareWeight(input.tareWeight().setScale(uomPrecision, RoundingMode.HALF_UP));
            entity.setGrossWeight(input.grossWeight().setScale(uomPrecision, RoundingMode.HALF_UP));
            entity.setNetWeight(netWeight);
            entity.setInnerBag(TextSanitizer.requirePlainText(input.innerBag()));
            entity.setMiddleBag(TextSanitizer.requirePlainText(input.middleBag()));
            entity.setOuterBag(TextSanitizer.requirePlainText(input.outerBag()));

            if (input.sscc() != null && !input.sscc().isBlank()) {
                String normalizedSscc = SsccGenerator.normalizeAndValidate(
                        TextSanitizer.requireNonBlankPlainText(input.sscc(), "sscc"));
                if (!normalizedSscc.equals(entity.getSscc()) && batchContainerRepository.existsBySscc(normalizedSscc)) {
                    throw new BatchConflictException("SSCC already exists: " + normalizedSscc);
                }
                entity.setSscc(normalizedSscc);
            } else if (entity.getSscc() == null || entity.getSscc().isBlank()) {
                entity.setSscc(ssccGenerator.generateUnique(gs1Prefix));
            }

            if (input.isScrapped() != null) {
                entity.setScrapped(input.isScrapped());
            }
            entity.setScrapReason(TextSanitizer.requirePlainText(input.scrapReason()));
            entity.setUpdatedBy(actorId);
            toSave.add(entity);
        }

        List<BatchContainer> toDelete = existingContainers.stream()
                .filter(c -> !retainedIds.contains(c.getId()))
                .toList();
        if (!toDelete.isEmpty()) {
            batchContainerRepository.deleteAll(toDelete);
            batchContainerRepository.flush();
        }

        batchContainerRepository.saveAll(toSave);
    }

    private BatchSummaryDto toSummaryDto(Batch b, int containerCount, int approvedContainerCount) {
        Product p = b.getProduct();
        return new BatchSummaryDto(
                b.getId(),
                p.getId(),
                p.getCode(),
                p.getName(),
                p.getUpic(),
                p.getUom().getCode(),
                b.getBatchNo(),
                b.isLot(),
                b.getMfgDate(),
                b.getExpiryDate(),
                b.getRetestDate(),
                b.getBatchSize(),
                b.getUomPrecision(),
                b.getCustomerName(),
                b.getSaleorderNo(),
                b.getStatus(),
                BatchStatus.label(b.getStatus()),
                containerCount,
                approvedContainerCount,
                b.getCreatedAt(),
                b.getUpdatedAt(),
                b.getVersion()
        );
    }

    private BatchDetailDto toDetailDto(Batch b) {
        Product p = b.getProduct();
        List<BatchContainerDto> containers = batchContainerRepository.findByBatchIdOrderByIdAsc(b.getId())
                .stream()
                .map(c -> toContainerDto(c, b.getUomPrecision()))
                .toList();
        List<BatchChecklistDto> checklists = checklistService.getBatchChecklists(b.getId());
        List<ElectronicSignatureDto> signatures = electronicSignatureService.findByEntity("BATCH", b.getId());

        return new BatchDetailDto(
                b.getId(),
                p.getId(),
                p.getCode(),
                p.getName(),
                p.getUpic(),
                p.getManufacturer().getName(),
                p.getUom().getCode(),
                b.getBatchNo(),
                b.isLot(),
                b.getMfgDate(),
                b.getExpiryDate(),
                b.getRetestDate(),
                b.getBatchSize(),
                b.getBalanceNo(),
                b.getLeastCount(),
                b.getUomPrecision(),
                b.isControlledRoom(),
                b.getStorageCondition(),
                b.getSaleorderNo(),
                b.getCustomerName(),
                b.getTotalDispatchQty(),
                b.isSpecimenCopy(),
                b.getLabelCopy(),
                b.isOuterLabel(),
                b.getStatus(),
                BatchStatus.label(b.getStatus()),
                b.getRemarks(),
                b.getProdApprovedBy(),
                b.getProdApprovedAt(),
                b.getQaApprovedBy(),
                b.getQaApprovedAt(),
                b.getVerifiedBy(),
                b.getVerifiedAt(),
                b.getScrappedBy(),
                b.getScrappedAt(),
                b.getScrapReason(),
                b.getCreatedAt(),
                b.getUpdatedAt(),
                b.getVersion(),
                containers,
                checklists,
                signatures
        );
    }

    private BatchContainerDto toContainerDto(BatchContainer c, short uomPrecision) {
        GwqDeviation gwq = weightPrecisionValidator.evaluateQaDeviation(
                c.getGrossWeight(),
                c.getGrossWeightQa(),
                uomPrecision
        );
        return new BatchContainerDto(
                c.getId(),
                c.getBatch().getId(),
                c.getContainerType(),
                ContainerType.label(c.getContainerType()),
                c.getSealNo(),
                c.getUom().getId(),
                c.getUom().getCode(),
                c.getContainerNo(),
                c.getContainerSize(),
                c.getContainerArNo(),
                c.getTareWeight(),
                c.getGrossWeight(),
                c.getNetWeight(),
                c.getGrossWeightQa(),
                gwq.deviation(),
                gwq.maxAllowedDeviation(),
                gwq.withinTolerance(),
                c.getInnerBag(),
                c.getMiddleBag(),
                c.getOuterBag(),
                c.getSscc(),
                c.getQrSignatureB64url(),
                c.getQrKeyId(),
                c.isApproved(),
                c.isScrapped(),
                c.getScrapReason(),
                c.getCreatedAt(),
                c.getUpdatedAt(),
                c.getVersion()
        );
    }

    private Map<String, Object> buildCanonicalSnapshot(Batch batch, List<BatchContainer> containers) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("batchId", batch.getId());
        snapshot.put("batchNo", batch.getBatchNo());
        snapshot.put("productId", batch.getProduct().getId());
        snapshot.put("productUpic", batch.getProduct().getUpic());
        snapshot.put("status", batch.getStatus());
        snapshot.put("mfgDate", batch.getMfgDate() != null ? batch.getMfgDate().toString() : null);
        snapshot.put("expiryDate", batch.getExpiryDate() != null ? batch.getExpiryDate().toString() : null);
        snapshot.put("batchSize", batch.getBatchSize());
        snapshot.put("uomPrecision", batch.getUomPrecision());

        List<Map<String, Object>> containerSnapshots = new ArrayList<>(containers.size());
        for (BatchContainer c : containers) {
            Map<String, Object> cm = new LinkedHashMap<>();
            cm.put("id", c.getId());
            cm.put("containerNo", c.getContainerNo());
            cm.put("sscc", c.getSscc());
            cm.put("tareWeight", c.getTareWeight());
            cm.put("grossWeight", c.getGrossWeight());
            cm.put("netWeight", c.getNetWeight());
            cm.put("grossWeightQa", c.getGrossWeightQa());
            cm.put("sealNo", c.getSealNo());
            cm.put("isApproved", c.isApproved());
            cm.put("isScrapped", c.isScrapped());
            containerSnapshots.add(cm);
        }
        snapshot.put("containers", containerSnapshots);
        return snapshot;
    }
}
