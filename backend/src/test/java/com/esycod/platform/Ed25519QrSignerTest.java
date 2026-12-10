package com.esycod.platform;

import static org.assertj.core.api.Assertions.assertThat;

import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchContainer;
import com.esycod.platform.masterdata.Product;
import com.esycod.platform.masterdata.ProductType;
import com.esycod.platform.masterdata.Uom;
import com.esycod.platform.org.Manufacturer;
import com.esycod.platform.qr.Ed25519QrSigner;
import com.esycod.platform.qr.Ed25519QrSigner.ParsedQrPayload;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class Ed25519QrSignerTest {

    private final Ed25519QrSigner signer = new Ed25519QrSigner("", "", "sarv-test-key-v1");

    @Test
    void signsAndVerifiesCanonical14FieldPayload() {
        Batch batch = sampleBatch();
        BatchContainer container = sampleContainer(batch);

        String fullQr = signer.buildSignedQr(batch, container);
        assertThat(fullQr).contains("|VER=2|SIG=");

        ParsedQrPayload parsed = signer.parseAndVerify(fullQr);
        assertThat(parsed.signatureValid()).isTrue();
        assertThat(parsed.upic()).isEqualTo("AAICS6960Q01QX93N95");
        assertThat(parsed.batchNo()).isEqualTo("SB26-001");
        assertThat(parsed.sscc()).isEqualTo("AAICS6960Q018KYG0YK");
        assertThat(parsed.version()).isEqualTo("VER=2");
    }

    @Test
    void rejectsSingleByteTamperInPayload() {
        Batch batch = sampleBatch();
        BatchContainer container = sampleContainer(batch);

        String fullQr = signer.buildSignedQr(batch, container);
        // Tamper one character in batch number
        String tampered = fullQr.replace("SB26-001", "SB26-002");

        ParsedQrPayload parsed = signer.parseAndVerify(tampered);
        assertThat(parsed.signatureValid()).isFalse();
    }

    @Test
    void rendersValidQrPngBytes() {
        byte[] png = signer.renderQrPng("UPIC|TEST|VER=2|SIG=ABC", 180);
        assertThat(png).isNotEmpty();
        // PNG magic header: 89 50 4E 47
        assertThat(png[0]).isEqualTo((byte) 0x89);
        assertThat(png[1]).isEqualTo((byte) 0x50);
    }

    private static Batch sampleBatch() {
        Manufacturer mfg = new Manufacturer();
        mfg.setName("M/s Sarv Biolabs Private Limited");
        mfg.setDrugLicenseNo("S-MNB/08/07");
        mfg.setAddress("Kala Amb, HP");
        mfg.setLabelFormatNo("Format No: F/QA/058/02-02");

        ProductType type = new ProductType();
        type.setName("API");
        type.setBrandName("SarvOnco");

        Uom uom = new Uom();
        uom.setCode("KGS");

        Product product = new Product();
        product.setCode("SB-API-001");
        product.setName("Paclitaxel USP");
        product.setUpic("AAICS6960Q01QX93N95");
        product.setManufacturer(mfg);
        product.setProductType(type);
        product.setUom(uom);
        product.setStorage("2-8 C");

        Batch batch = new Batch();
        batch.setProduct(product);
        batch.setBatchNo("SB26-001");
        batch.setMfgDate(LocalDate.of(2026, 11, 15));
        batch.setExpiryDate(LocalDate.of(2028, 11, 14));
        batch.setBatchSize(new BigDecimal("50.000"));
        batch.setUomPrecision((short) 3);
        return batch;
    }

    private static BatchContainer sampleContainer(Batch batch) {
        BatchContainer c = new BatchContainer();
        c.setBatch(batch);
        c.setContainerNo("DRUM-01");
        c.setSscc("AAICS6960Q018KYG0YK");
        c.setUom(batch.getProduct().getUom());
        c.setTareWeight(new BigDecimal("2.500"));
        c.setGrossWeight(new BigDecimal("27.500"));
        c.setNetWeight(new BigDecimal("25.000"));
        return c;
    }
}
