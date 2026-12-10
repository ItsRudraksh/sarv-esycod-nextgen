package com.esycod.platform.verification;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchConflictException;
import com.esycod.platform.batch.BatchContainer;
import com.esycod.platform.batch.BatchContainerRepository;
import com.esycod.platform.batch.BatchRepository;
import com.esycod.platform.batch.BatchStatus;
import com.esycod.platform.batch.ContainerType;
import com.esycod.platform.masterdata.Product;
import com.esycod.platform.org.Manufacturer;
import com.esycod.platform.qr.Ed25519QrSigner;
import com.esycod.platform.qr.Ed25519QrSigner.ParsedQrPayload;
import com.esycod.platform.security.EsycodUserDetails;
import com.esycod.platform.verification.VerificationDtos.PublicVerifyResponse;
import com.esycod.platform.verification.VerificationDtos.QrVerificationDto;
import com.esycod.platform.verification.VerificationDtos.QrVerifyRequest;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.SqlParameterValue;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VerificationService {

    private static final int MAX_PROOF_BYTES = 200 * 1024; // 200 KB cap for compressed WebP proof

    private final BatchRepository batchRepository;
    private final BatchContainerRepository batchContainerRepository;
    private final Ed25519QrSigner qrSigner;
    private final AuditService auditService;
    private final JdbcTemplate jdbcTemplate;
    private final Path proofBaseDir;

    public VerificationService(
            BatchRepository batchRepository,
            BatchContainerRepository batchContainerRepository,
            Ed25519QrSigner qrSigner,
            AuditService auditService,
            JdbcTemplate jdbcTemplate,
            @Value("${esycod.storage.proof-dir:./data/qr-proofs}") String proofDir
    ) {
        this.batchRepository = batchRepository;
        this.batchContainerRepository = batchContainerRepository;
        this.qrSigner = qrSigner;
        this.auditService = auditService;
        this.jdbcTemplate = jdbcTemplate;
        this.proofBaseDir = Path.of(proofDir).toAbsolutePath().normalize();
    }

    @Transactional(readOnly = true)
    public PublicVerifyResponse publicVerify(String sscc, String signature) {
        String cleanSscc = sscc == null ? "" : sscc.trim().toUpperCase();
        Optional<BatchContainer> opt = batchContainerRepository.findBySscc(cleanSscc);
        if (opt.isEmpty()) {
            return PublicVerifyResponse.notFound(cleanSscc);
        }

        BatchContainer container = opt.get();
        Batch batch = container.getBatch();
        Product product = batch.getProduct();
        Manufacturer mfg = product.getManufacturer();

        String status;
        boolean valid;
        if (container.isScrapped() || batch.getStatus() == BatchStatus.SCRAPPED) {
            status = "SCRAPPED";
            valid = false;
        } else {
            String canonical = qrSigner.buildCanonicalPayload(batch, container);
            boolean cryptoOk = qrSigner.verify(canonical, signature);
            boolean storedOk = container.getQrSignatureB64url() != null
                    && container.getQrSignatureB64url().equals(signature);
            valid = cryptoOk && storedOk;
            status = valid ? "AUTHENTIC" : "INVALID_SIGNATURE";
        }

        return new PublicVerifyResponse(
                valid,
                status,
                container.getSscc(),
                product.getUpic(),
                batch.getBatchNo(),
                product.getName(),
                product.getCode(),
                mfg.getName(),
                mfg.getDrugLicenseNo(),
                batch.getMfgDate(),
                batch.getExpiryDate(),
                batch.getRetestDate(),
                container.getContainerNo(),
                ContainerType.label(container.getContainerType()),
                container.getGrossWeight(),
                container.getNetWeight(),
                container.getUom().getCode(),
                batch.getStorageCondition() != null && !batch.getStorageCondition().isBlank()
                        ? batch.getStorageCondition()
                        : product.getStorage(),
                BatchStatus.label(batch.getStatus()),
                container.getQrKeyId(),
                Instant.now()
        );
    }

    @Transactional(readOnly = true)
    public List<QrVerificationDto> listVerifications(Long batchId) {
        if (!batchRepository.existsById(batchId)) {
            throw new EntityNotFoundException("Batch not found: " + batchId);
        }
        return jdbcTemplate.query(
                """
                SELECT qv.id, qv.batch_id, qv.container_id, bc.container_no,
                       qv.scanned_sscc, qv.scanned_upic, qv.scanned_batch_no,
                       qv.signature_valid, qv.match_status, qv.proof_sha256,
                       qv.verified_by, u.display_name AS verified_by_name,
                       host(qv.ip_address) AS ip_address, qv.verified_at
                FROM qr_verifications qv
                JOIN batch_containers bc ON bc.id = qv.container_id
                JOIN users u ON u.id = qv.verified_by
                WHERE qv.batch_id = ?
                ORDER BY qv.verified_at DESC, qv.id DESC
                """,
                (rs, rowNum) -> {
                    Timestamp ts = rs.getTimestamp("verified_at");
                    return new QrVerificationDto(
                            rs.getLong("id"),
                            rs.getLong("batch_id"),
                            rs.getLong("container_id"),
                            rs.getString("container_no"),
                            rs.getString("scanned_sscc").trim(),
                            rs.getString("scanned_upic").trim(),
                            rs.getString("scanned_batch_no"),
                            rs.getBoolean("signature_valid"),
                            rs.getString("match_status"),
                            rs.getString("proof_sha256") != null ? rs.getString("proof_sha256").trim() : null,
                            rs.getLong("verified_by"),
                            rs.getString("verified_by_name"),
                            rs.getString("ip_address"),
                            ts != null ? ts.toInstant() : Instant.now()
                    );
                },
                batchId
        );
    }

    @Transactional
    public QrVerificationDto verifyQr(
            Long batchId,
            QrVerifyRequest req,
            EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        Batch batch = batchRepository.findById(batchId)
                .orElseThrow(() -> new EntityNotFoundException("Batch not found: " + batchId));

        if (batch.getStatus() != BatchStatus.APPROVED && batch.getStatus() != BatchStatus.VERIFIED) {
            throw new BatchConflictException(
                    "QR verification requires an APPROVED or VERIFIED batch. Current status: "
                            + BatchStatus.label(batch.getStatus()));
        }

        List<BatchContainer> activeContainers = batchContainerRepository.findByBatchIdOrderByIdAsc(batchId)
                .stream()
                .filter(c -> !c.isScrapped())
                .toList();
        if (activeContainers.isEmpty()) {
            throw new BatchConflictException("Batch has no active containers to verify.");
        }

        ParsedQrPayload parsed = qrSigner.parseAndVerify(req.qrPayload());

        BatchContainer matchedContainer = activeContainers.stream()
                .filter(c -> c.getSscc().equalsIgnoreCase(parsed.sscc()))
                .findFirst()
                .orElse(activeContainers.getFirst());

        boolean ssccFoundInBatch = activeContainers.stream()
                .anyMatch(c -> c.getSscc().equalsIgnoreCase(parsed.sscc()));
        boolean fieldsMatch = ssccFoundInBatch
                && batch.getProduct().getUpic().equalsIgnoreCase(parsed.upic())
                && batch.getBatchNo().equalsIgnoreCase(parsed.batchNo());

        String matchStatus;
        if (!parsed.signatureValid()) {
            matchStatus = "INVALID_SIGNATURE";
        } else if (!fieldsMatch) {
            matchStatus = "MISMATCH";
        } else {
            matchStatus = "MATCHED";
        }

        String proofPath = null;
        String proofSha256 = null;
        if (req.proofWebpBase64() != null && !req.proofWebpBase64().isBlank()) {
            ProofFile saved = saveProofWebp(batchId, matchedContainer.getSscc(), req.proofWebpBase64());
            proofPath = saved.relativePath();
            proofSha256 = saved.sha256();
        }

        String scannedSscc = padOrTrim19(parsed.sscc().isBlank() ? matchedContainer.getSscc() : parsed.sscc());
        String scannedUpic = padOrTrim19(parsed.upic().isBlank() ? batch.getProduct().getUpic() : parsed.upic());
        String scannedBatch = parsed.batchNo().isBlank() ? "UNKNOWN" : parsed.batchNo();
        String ip = resolveIp(request);

        Long verificationId = jdbcTemplate.queryForObject(
                """
                INSERT INTO qr_verifications (
                    batch_id, container_id, scanned_sscc, scanned_upic, scanned_batch_no,
                    signature_valid, match_status, proof_webp_path, proof_sha256,
                    verified_by, ip_address
                ) VALUES (
                    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CAST(? AS inet)
                )
                RETURNING id
                """,
                Long.class,
                batchId,
                matchedContainer.getId(),
                scannedSscc,
                scannedUpic,
                scannedBatch,
                parsed.signatureValid(),
                matchStatus,
                new SqlParameterValue(Types.VARCHAR, proofPath),
                new SqlParameterValue(Types.CHAR, proofSha256),
                actor.getId(),
                ip
        );

        Map<String, Object> auditState = new LinkedHashMap<>();
        auditState.put("verificationId", verificationId);
        auditState.put("batchId", batchId);
        auditState.put("containerId", matchedContainer.getId());
        auditState.put("scannedSscc", scannedSscc);
        auditState.put("signatureValid", parsed.signatureValid());
        auditState.put("matchStatus", matchStatus);
        auditState.put("proofSha256", proofSha256);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "QR_VERIFICATION", String.valueOf(verificationId), matchStatus,
                null, auditState, request
        );

        // Auto-transition APPROVED (3) -> VERIFIED (4) once all active containers have MATCHED
        if ("MATCHED".equals(matchStatus) && batch.getStatus() == BatchStatus.APPROVED) {
            Set<Long> matchedContainerIds = jdbcTemplate.queryForList(
                    "SELECT DISTINCT container_id FROM qr_verifications WHERE batch_id = ? AND match_status = 'MATCHED'",
                    Long.class,
                    batchId
            ).stream().collect(Collectors.toSet());

            boolean allVerified = activeContainers.stream()
                    .allMatch(c -> matchedContainerIds.contains(c.getId()));
            if (allVerified) {
                batch.setStatus(BatchStatus.VERIFIED);
                batch.setVerifiedBy(actor.getId());
                batch.setVerifiedAt(Instant.now());
                batch.setUpdatedBy(actor.getId());
                batchRepository.save(batch);

                auditService.log(
                        actor.getId(), actor.getEmail(), actor.getDisplayName(),
                        "BATCH", String.valueOf(batchId), "BATCH_VERIFIED",
                        Map.of("status", BatchStatus.APPROVED),
                        Map.of("status", BatchStatus.VERIFIED, "verifiedContainers", activeContainers.size()),
                        request
                );
            }
        }

        return new QrVerificationDto(
                verificationId,
                batchId,
                matchedContainer.getId(),
                matchedContainer.getContainerNo(),
                scannedSscc,
                scannedUpic,
                scannedBatch,
                parsed.signatureValid(),
                matchStatus,
                proofSha256,
                actor.getId(),
                actor.getDisplayName(),
                ip,
                Instant.now()
        );
    }

    private ProofFile saveProofWebp(Long batchId, String sscc, String base64Input) {
        String raw = base64Input.trim();
        int commaIdx = raw.indexOf(',');
        if (commaIdx > 0) {
            raw = raw.substring(commaIdx + 1);
        }
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(raw);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Invalid Base64 proof image payload.");
        }
        if (bytes.length > MAX_PROOF_BYTES) {
            throw new IllegalArgumentException("Proof WebP image exceeds 200 KB limit.");
        }

        String sha256 = sha256Hex(bytes);
        String relPath = "batch-" + batchId + "/" + sscc + "-" + Instant.now().toEpochMilli() + ".webp";
        Path target = proofBaseDir.resolve(relPath).normalize();
        if (!target.startsWith(proofBaseDir)) {
            throw new IllegalArgumentException("Invalid proof path.");
        }
        try {
            Files.createDirectories(target.getParent());
            Files.write(target, bytes);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to persist QR proof WebP image.", ex);
        }
        return new ProofFile(relPath, sha256);
    }

    private static String sha256Hex(byte[] bytes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(bytes));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static String padOrTrim19(String value) {
        String clean = value.trim().toUpperCase();
        if (clean.length() == 19) {
            return clean;
        }
        if (clean.length() > 19) {
            return clean.substring(0, 19);
        }
        return String.format("%-19s", clean).replace(' ', '0');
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

    private record ProofFile(String relativePath, String sha256) {
    }
}
