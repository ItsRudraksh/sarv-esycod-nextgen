package com.esycod.platform.printing;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchConflictException;
import com.esycod.platform.batch.BatchContainer;
import com.esycod.platform.batch.BatchContainerRepository;
import com.esycod.platform.batch.BatchRepository;
import com.esycod.platform.batch.BatchStatus;
import com.esycod.platform.common.TextSanitizer;
import com.esycod.platform.printing.PrintDtos.ContainerQrPayloadDto;
import com.esycod.platform.printing.PrintDtos.PrintEventDto;
import com.esycod.platform.printing.PrintDtos.PrintRequest;
import com.esycod.platform.qr.Ed25519QrSigner;
import com.esycod.platform.security.ElectronicSignatureDto;
import com.esycod.platform.security.ElectronicSignatureService;
import com.esycod.platform.security.EsycodUserDetails;
import com.esycod.platform.security.PermissionEvaluatorBean;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.SqlParameterValue;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PrintingService {

    private static final Set<String> VALID_PRINT_TYPES = Set.of("LABEL_PDF", "LABEL_ZPL", "PACKING_SLIP");

    private final BatchRepository batchRepository;
    private final BatchContainerRepository batchContainerRepository;
    private final Ed25519QrSigner qrSigner;
    private final LabelPdfGenerator labelPdfGenerator;
    private final ZplLabelGenerator zplLabelGenerator;
    private final ElectronicSignatureService electronicSignatureService;
    private final PermissionEvaluatorBean permissionEvaluator;
    private final AuditService auditService;
    private final JdbcTemplate jdbcTemplate;

    public PrintingService(
            BatchRepository batchRepository,
            BatchContainerRepository batchContainerRepository,
            Ed25519QrSigner qrSigner,
            LabelPdfGenerator labelPdfGenerator,
            ZplLabelGenerator zplLabelGenerator,
            ElectronicSignatureService electronicSignatureService,
            PermissionEvaluatorBean permissionEvaluator,
            AuditService auditService,
            JdbcTemplate jdbcTemplate
    ) {
        this.batchRepository = batchRepository;
        this.batchContainerRepository = batchContainerRepository;
        this.qrSigner = qrSigner;
        this.labelPdfGenerator = labelPdfGenerator;
        this.zplLabelGenerator = zplLabelGenerator;
        this.electronicSignatureService = electronicSignatureService;
        this.permissionEvaluator = permissionEvaluator;
        this.auditService = auditService;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public List<PrintEventDto> listPrintEvents(Long batchId) {
        if (!batchRepository.existsById(batchId)) {
            throw new EntityNotFoundException("Batch not found: " + batchId);
        }
        return jdbcTemplate.query(
                """
                SELECT pe.id, pe.batch_id, pe.print_type, pe.copy_number, pe.is_reprint,
                       pe.reprint_reason, pe.esig_id, pe.printed_by, u.display_name AS printed_by_name,
                       host(pe.ip_address) AS ip_address, pe.printed_at
                FROM print_events pe
                JOIN users u ON u.id = pe.printed_by
                WHERE pe.batch_id = ?
                ORDER BY pe.printed_at DESC, pe.id DESC
                """,
                (rs, rowNum) -> {
                    Long esigId = rs.getObject("esig_id") != null ? rs.getLong("esig_id") : null;
                    Timestamp ts = rs.getTimestamp("printed_at");
                    return new PrintEventDto(
                            rs.getLong("id"),
                            rs.getLong("batch_id"),
                            rs.getString("print_type"),
                            rs.getInt("copy_number"),
                            rs.getBoolean("is_reprint"),
                            rs.getString("reprint_reason"),
                            esigId,
                            rs.getLong("printed_by"),
                            rs.getString("printed_by_name"),
                            rs.getString("ip_address"),
                            ts != null ? ts.toInstant() : Instant.now()
                    );
                },
                batchId
        );
    }

    @Transactional
    public List<ContainerQrPayloadDto> getSignedQrPayloads(Long batchId) {
        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + batchId));
        List<BatchContainer> containers = ensureSignedContainers(batch);

        return containers.stream().map(c -> {
            String canonical = qrSigner.buildCanonicalPayload(batch, c);
            String sig = c.getQrSignatureB64url();
            String fullQr = canonical + "|SIG=" + sig;
            String verifyPath = "/verify/" + c.getSscc() + "?s="
                    + URLEncoder.encode(sig, StandardCharsets.UTF_8);
            return new ContainerQrPayloadDto(
                    c.getId(),
                    c.getContainerNo(),
                    c.getSscc(),
                    fullQr,
                    sig,
                    c.getQrKeyId(),
                    verifyPath
            );
        }).toList();
    }

    @Transactional
    public GeneratedPrintDocument executePrint(
            Long batchId,
            PrintRequest req,
            Authentication authentication,
            EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        String printType = req.printType() != null ? req.printType().trim().toUpperCase(Locale.ROOT) : "";
        if (!VALID_PRINT_TYPES.contains(printType)) {
            throw new IllegalArgumentException("printType must be one of LABEL_PDF, LABEL_ZPL, PACKING_SLIP.");
        }

        // Enforce Layer-2 print capability
        if ("PACKING_SLIP".equals(printType)) {
            if (!permissionEvaluator.canPrintPacking(authentication)) {
                throw new AccessDeniedException("User lacks canPrintPacking permission.");
            }
        } else {
            if (!permissionEvaluator.canPrintLabel(authentication)) {
                throw new AccessDeniedException("User lacks canPrintLabel permission.");
            }
        }

        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + batchId));

        boolean specimen = Boolean.TRUE.equals(req.specimenCopy());
        if (specimen) {
            if (batch.getStatus() != BatchStatus.FOR_QA && batch.getStatus() != BatchStatus.APPROVED
                    && batch.getStatus() != BatchStatus.VERIFIED) {
                throw new BatchConflictException("Specimen print requires batch status FOR_QA, APPROVED, or VERIFIED.");
            }
        } else if (batch.getStatus() != BatchStatus.APPROVED && batch.getStatus() != BatchStatus.VERIFIED) {
            throw new BatchConflictException(
                    "Controlled printing requires an APPROVED or VERIFIED batch. Current status: "
                            + BatchStatus.label(batch.getStatus()));
        }

        List<BatchContainer> activeContainers = ensureSignedContainers(batch);
        if (activeContainers.isEmpty()) {
            throw new BatchConflictException("Batch has no active containers available for printing.");
        }

        Integer priorCountObj = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM print_events WHERE batch_id = ? AND print_type = ?",
                Integer.class,
                batchId,
                printType
        );
        int priorCount = priorCountObj != null ? priorCountObj : 0;
        int copyNumber = priorCount + 1;
        boolean isReprint = !specimen && priorCount >= 1;

        Long esigId = null;
        String sanitizedReprintReason = null;
        if (isReprint) {
            if (req.password() == null || req.password().isBlank()
                    || req.reprintReason() == null || req.reprintReason().isBlank()) {
                throw new AccessDeniedException(
                        "Electronic signature password and reprint reason are required for reprints.");
            }
            sanitizedReprintReason = TextSanitizer.requireNonBlankPlainText(req.reprintReason(), "reprintReason");
            String meaning = (req.meaning() != null && !req.meaning().isBlank())
                    ? TextSanitizer.requireNonBlankPlainText(req.meaning(), "meaning")
                    : "Authorized Reprint #" + (copyNumber - 1) + " (" + printType + ")";

            Map<String, Object> snapshot = new LinkedHashMap<>();
            snapshot.put("batchId", batch.getId());
            snapshot.put("batchNo", batch.getBatchNo());
            snapshot.put("printType", printType);
            snapshot.put("copyNumber", copyNumber);
            snapshot.put("reprintReason", sanitizedReprintReason);

            ElectronicSignatureDto sig = electronicSignatureService.signAndRecord(
                    actor,
                    req.password(),
                    "BATCH",
                    batch.getId(),
                    "REPRINT",
                    meaning,
                    sanitizedReprintReason,
                    snapshot,
                    request
            );
            esigId = sig.id();
        } else if (req.reprintReason() != null && !req.reprintReason().isBlank()) {
            sanitizedReprintReason = TextSanitizer.requirePlainText(req.reprintReason());
        }

        String watermark = specimen
                ? "SPECIMEN"
                : (isReprint ? "REPRINT #" + (copyNumber - 1) : "CONTROLLED COPY");

        String ip = resolveIp(request);
        Long printEventId = jdbcTemplate.queryForObject(
                """
                INSERT INTO print_events (
                    batch_id, print_type, copy_number, is_reprint, reprint_reason,
                    esig_id, printed_by, ip_address
                ) VALUES (
                    ?, ?, ?, ?, ?, ?, ?, CAST(? AS inet)
                )
                RETURNING id
                """,
                Long.class,
                batchId,
                printType,
                copyNumber,
                isReprint,
                new SqlParameterValue(Types.VARCHAR, sanitizedReprintReason),
                new SqlParameterValue(Types.BIGINT, esigId),
                actor.getId(),
                ip
        );

        Map<String, Object> auditState = new LinkedHashMap<>();
        auditState.put("printEventId", printEventId);
        auditState.put("batchId", batchId);
        auditState.put("batchNo", batch.getBatchNo());
        auditState.put("printType", printType);
        auditState.put("copyNumber", copyNumber);
        auditState.put("isReprint", isReprint);
        auditState.put("watermark", watermark);
        auditState.put("esigId", esigId);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "PRINT_EVENT", String.valueOf(printEventId),
                isReprint ? "REPRINT" : "PRINT",
                null, auditState, request
        );

        byte[] content;
        String contentType;
        String filename;
        String safeBatch = batch.getBatchNo().replaceAll("[^A-Za-z0-9._-]", "_");

        if ("LABEL_ZPL".equals(printType)) {
            content = zplLabelGenerator.generateZpl(batch, activeContainers, watermark).getBytes(StandardCharsets.UTF_8);
            contentType = "text/plain; charset=utf-8";
            filename = safeBatch + "_labels_copy" + copyNumber + ".zpl";
        } else if ("PACKING_SLIP".equals(printType)) {
            content = labelPdfGenerator.generatePackingSlipPdf(batch, activeContainers, watermark);
            contentType = "application/pdf";
            filename = safeBatch + "_packing_slip_copy" + copyNumber + ".pdf";
        } else {
            content = labelPdfGenerator.generateLabelPdf(batch, activeContainers, watermark);
            contentType = "application/pdf";
            filename = safeBatch + "_labels_copy" + copyNumber + ".pdf";
        }

        return new GeneratedPrintDocument(printEventId, copyNumber, watermark, contentType, filename, content);
    }

    private List<BatchContainer> ensureSignedContainers(Batch batch) {
        List<BatchContainer> containers = batchContainerRepository.findByBatchIdOrderByIdAsc(batch.getId())
                .stream()
                .filter(c -> !c.isScrapped())
                .toList();

        boolean modified = false;
        for (BatchContainer c : containers) {
            if (c.getQrSignatureB64url() == null || c.getQrSignatureB64url().isBlank()) {
                String canonical = qrSigner.buildCanonicalPayload(batch, c);
                c.setQrSignatureB64url(qrSigner.signPayload(canonical));
                c.setQrKeyId(qrSigner.getKeyId());
                modified = true;
            }
        }
        if (modified) {
            batchContainerRepository.saveAll(containers);
        }
        return containers;
    }

    private static String resolveIp(HttpServletRequest request) {
        if (request == null) {
            return "127.0.0.1";
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String addr = request.getRemoteAddr();
        return (addr == null || addr.isBlank()) ? "127.0.0.1" : addr;
    }

    public record GeneratedPrintDocument(
            Long printEventId,
            int copyNumber,
            String watermark,
            String contentType,
            String filename,
            byte[] bytes
    ) {
    }
}
