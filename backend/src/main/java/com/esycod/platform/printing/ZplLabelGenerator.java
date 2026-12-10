package com.esycod.platform.printing;

import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchContainer;
import com.esycod.platform.masterdata.Product;
import com.esycod.platform.org.Manufacturer;
import com.esycod.platform.qr.Ed25519QrSigner;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Generates raw Zebra ZPL II commands for thermal pharmaceutical container labels.
 */
@Component
public class ZplLabelGenerator {

    private final Ed25519QrSigner qrSigner;

    public ZplLabelGenerator(Ed25519QrSigner qrSigner) {
        this.qrSigner = qrSigner;
    }

    public String generateZpl(Batch batch, List<BatchContainer> containers, String watermarkText) {
        Product product = batch.getProduct();
        Manufacturer mfg = product.getManufacturer();
        String formatNo = (mfg.getLabelFormatNo() != null && !mfg.getLabelFormatNo().isBlank())
                ? mfg.getLabelFormatNo()
                : "Format No: F/QA/058/02-02";
        short precision = batch.getUomPrecision();

        StringBuilder sb = new StringBuilder();
        for (BatchContainer c : containers) {
            String signedQr = qrSigner.buildCanonicalPayload(batch, c) + "|SIG=" + safe(c.getQrSignatureB64url());
            sb.append("^XA\n");
            sb.append("^CI28\n");
            sb.append("^FO30,25^A0N,30,30^FD").append(escapeZpl(mfg.getName())).append("^FS\n");
            sb.append("^FO30,62^A0N,20,20^FD").append(escapeZpl(formatNo)).append("  |  ")
                    .append(escapeZpl(watermarkText)).append("^FS\n");
            sb.append("^FO30,90^GB760,2,2^FS\n");
            sb.append("^FO30,108^A0N,24,24^FDProduct: ").append(escapeZpl(product.getName())).append("^FS\n");
            sb.append("^FO30,140^A0N,22,22^FDUPIC: ").append(escapeZpl(product.getUpic())).append("^FS\n");
            sb.append("^FO30,170^A0N,22,22^FDBatch: ").append(escapeZpl(batch.getBatchNo()))
                    .append("  Cont: ").append(escapeZpl(c.getContainerNo())).append("^FS\n");
            sb.append("^FO30,200^A0N,22,22^FDSSCC: ").append(escapeZpl(c.getSscc())).append("^FS\n");
            sb.append("^FO30,230^A0N,20,20^FDMfg: ").append(batch.getMfgDate())
                    .append("  Exp: ").append(batch.getExpiryDate() != null ? batch.getExpiryDate() : "N/A").append("^FS\n");
            sb.append("^FO30,260^A0N,20,20^FDGross: ").append(fmtWeight(c.getGrossWeight(), precision))
                    .append("  Net: ").append(fmtWeight(c.getNetWeight(), precision))
                    .append(" ").append(escapeZpl(c.getUom().getCode())).append("^FS\n");
            sb.append("^FO530,108^BQN,2,4^FDQA,").append(escapeZpl(signedQr)).append("^FS\n");
            sb.append("^XZ\n");
        }
        return sb.toString();
    }

    private static String safe(String v) {
        return v == null ? "" : v;
    }

    private static String escapeZpl(String v) {
        if (v == null) {
            return "";
        }
        return v.replace("^", " ").replace("~", " ").replace("\r", " ").replace("\n", " ");
    }

    private static String fmtWeight(BigDecimal v, short precision) {
        if (v == null) {
            return "0";
        }
        return v.setScale(Math.max(1, Math.min(4, precision)), RoundingMode.HALF_UP).toPlainString();
    }
}
