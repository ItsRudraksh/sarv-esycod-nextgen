package com.esycod.platform.qr;

import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchContainer;
import com.esycod.platform.masterdata.Product;
import com.esycod.platform.org.Manufacturer;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.EnumMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Ed25519 cryptographic signer & verifier for ESYCOD NextGen v2 QR payloads.
 * Canonical 14-field payload:
 * UPIC|API|BRAND|MFG|ADD|BATCH|SIZE|MFG_DATE|EXP_DATE|SSCC|LICENCE|STORAGE|GROSS_WEIGHT|NET_WEIGHT|VER=2|SIG={Base64Url}
 */
@Service
public class Ed25519QrSigner {

    private static final Logger log = LoggerFactory.getLogger(Ed25519QrSigner.class);
    private static final String SIG_MARKER = "|SIG=";

    private final PrivateKey privateKey;
    private final PublicKey publicKey;
    private final String keyId;

    public Ed25519QrSigner(
            @Value("${esycod.qr.private-key-base64:}") String privateKeyBase64,
            @Value("${esycod.qr.public-key-base64:}") String publicKeyBase64,
            @Value("${esycod.qr.key-id:sarv-dev-ed25519-v1}") String keyId
    ) {
        this.keyId = (keyId == null || keyId.isBlank()) ? "sarv-dev-ed25519-v1" : keyId.trim();
        try {
            if (privateKeyBase64 != null && !privateKeyBase64.isBlank()
                    && publicKeyBase64 != null && !publicKeyBase64.isBlank()) {
                KeyFactory kf = KeyFactory.getInstance("Ed25519");
                this.privateKey = kf.generatePrivate(
                        new PKCS8EncodedKeySpec(Base64.getDecoder().decode(privateKeyBase64.trim())));
                this.publicKey = kf.generatePublic(
                        new X509EncodedKeySpec(Base64.getDecoder().decode(publicKeyBase64.trim())));
                log.info("Loaded configured Ed25519 QR signing keypair (keyId={}).", this.keyId);
            } else {
                KeyPairGenerator kpg = KeyPairGenerator.getInstance("Ed25519");
                KeyPair kp = kpg.generateKeyPair();
                this.privateKey = kp.getPrivate();
                this.publicKey = kp.getPublic();
                log.warn("ESYCOD_QR_PRIVATE_KEY_B64 not set; generated ephemeral dev Ed25519 keypair (keyId={}).",
                        this.keyId);
            }
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to initialize Ed25519 QR signer", ex);
        }
    }

    public String getKeyId() {
        return keyId;
    }

    public String buildCanonicalPayload(Batch batch, BatchContainer container) {
        Product product = batch.getProduct();
        Manufacturer mfg = product.getManufacturer();
        short precision = batch.getUomPrecision();

        String upic = cleanField(product.getUpic());
        String api = cleanField(product.getName());
        String brand = cleanField(product.getProductType() != null && product.getProductType().getBrandName() != null
                ? product.getProductType().getBrandName()
                : (product.getProductType() != null ? product.getProductType().getName() : ""));
        String mfgName = cleanField(mfg.getName());
        String address = cleanField(mfg.getAddress());
        String batchNo = cleanField(batch.getBatchNo());
        String size = cleanField(formatWeight(batch.getBatchSize(), precision) + " " + product.getUom().getCode());
        String mfgDate = batch.getMfgDate() != null ? batch.getMfgDate().toString() : "";
        String expDate = batch.getExpiryDate() != null
                ? batch.getExpiryDate().toString()
                : (batch.getRetestDate() != null ? batch.getRetestDate().toString() : "");
        String sscc = cleanField(container.getSscc());
        String licence = cleanField(product.getDrugLicNo() != null && !product.getDrugLicNo().isBlank()
                ? product.getDrugLicNo()
                : mfg.getDrugLicenseNo());
        String storage = cleanField(batch.getStorageCondition() != null && !batch.getStorageCondition().isBlank()
                ? batch.getStorageCondition()
                : product.getStorage());
        String grossWeight = formatWeight(container.getGrossWeight(), precision) + " " + container.getUom().getCode();
        String netWeight = formatWeight(container.getNetWeight(), precision) + " " + container.getUom().getCode();

        return String.join("|",
                upic,
                api,
                brand,
                mfgName,
                address,
                batchNo,
                size,
                mfgDate,
                expDate,
                sscc,
                licence,
                storage,
                grossWeight,
                netWeight,
                "VER=2"
        );
    }

    public String signPayload(String canonicalPayload) {
        try {
            Signature sig = Signature.getInstance("Ed25519");
            sig.initSign(privateKey);
            sig.update(canonicalPayload.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(sig.sign());
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to sign QR payload with Ed25519", ex);
        }
    }

    public String buildSignedQr(Batch batch, BatchContainer container) {
        String canonical = buildCanonicalPayload(batch, container);
        String signature = signPayload(canonical);
        return canonical + SIG_MARKER + signature;
    }

    public boolean verify(String canonicalPayload, String signatureB64Url) {
        if (canonicalPayload == null || canonicalPayload.isBlank()
                || signatureB64Url == null || signatureB64Url.isBlank()) {
            return false;
        }
        try {
            byte[] sigBytes = Base64.getUrlDecoder().decode(signatureB64Url.trim());
            Signature verifier = Signature.getInstance("Ed25519");
            verifier.initVerify(publicKey);
            verifier.update(canonicalPayload.getBytes(StandardCharsets.UTF_8));
            return verifier.verify(sigBytes);
        } catch (IllegalArgumentException | GeneralSecurityException ex) {
            return false;
        }
    }

    public ParsedQrPayload parseAndVerify(String fullQrPayload) {
        if (fullQrPayload == null || fullQrPayload.isBlank()) {
            return ParsedQrPayload.invalid();
        }
        String trimmed = fullQrPayload.trim();
        int sigIdx = trimmed.lastIndexOf(SIG_MARKER);
        if (sigIdx <= 0) {
            return ParsedQrPayload.invalid();
        }
        String canonical = trimmed.substring(0, sigIdx);
        String signature = trimmed.substring(sigIdx + SIG_MARKER.length()).trim();
        String[] parts = canonical.split("\\|", -1);
        if (parts.length != 15 || !"VER=2".equals(parts[14])) {
            return ParsedQrPayload.invalid();
        }
        boolean valid = verify(canonical, signature);
        return new ParsedQrPayload(
                parts[0],
                parts[1],
                parts[2],
                parts[3],
                parts[4],
                parts[5],
                parts[6],
                parts[7],
                parts[8],
                parts[9],
                parts[10],
                parts[11],
                parts[12],
                parts[13],
                parts[14],
                signature,
                valid
        );
    }

    public byte[] renderQrPng(String content, int sizePx) {
        try {
            Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
            hints.put(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M);
            hints.put(EncodeHintType.CHARACTER_SET, StandardCharsets.UTF_8.name());
            hints.put(EncodeHintType.MARGIN, 1);

            QRCodeWriter writer = new QRCodeWriter();
            BitMatrix matrix = writer.encode(content, BarcodeFormat.QR_CODE, sizePx, sizePx, hints);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(matrix, "PNG", out);
            return out.toByteArray();
        } catch (WriterException | IOException ex) {
            throw new IllegalStateException("Failed to generate QR PNG", ex);
        }
    }

    private static String cleanField(String value) {
        if (value == null) {
            return "";
        }
        return value.replace("|", "/").replace("\r", " ").replace("\n", " ").trim();
    }

    private static String formatWeight(BigDecimal value, short precision) {
        if (value == null) {
            return "";
        }
        int scale = Math.max(1, Math.min(4, precision));
        return value.setScale(scale, RoundingMode.HALF_UP).toPlainString();
    }

    public record ParsedQrPayload(
            String upic,
            String api,
            String brand,
            String mfg,
            String address,
            String batchNo,
            String size,
            String mfgDate,
            String expDate,
            String sscc,
            String licence,
            String storage,
            String grossWeight,
            String netWeight,
            String version,
            String signature,
            boolean signatureValid
    ) {
        public static ParsedQrPayload invalid() {
            return new ParsedQrPayload("", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", false);
        }
    }
}
