package com.esycod.platform;

import static org.assertj.core.api.Assertions.assertThat;

import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchContainer;
import com.esycod.platform.masterdata.Product;
import com.esycod.platform.masterdata.ProductType;
import com.esycod.platform.masterdata.Uom;
import com.esycod.platform.org.Manufacturer;
import com.esycod.platform.printing.ZplLabelGenerator;
import com.esycod.platform.qr.Ed25519QrSigner;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class ZplLabelGeneratorTest {

    @Test
    void generatesZplWithFormatNoWatermarkAndSignedQr() {
        Ed25519QrSigner signer = new Ed25519QrSigner("", "", "sarv-test-key-v1");
        ZplLabelGenerator generator = new ZplLabelGenerator(signer);

        Manufacturer mfg = new Manufacturer();
        mfg.setName("M/s Sarv Biolabs Private Limited");
        mfg.setDrugLicenseNo("S-MNB/08/07");
        mfg.setAddress("Kala Amb, HP");
        mfg.setLabelFormatNo("Format No: F/QA/058/02-02");

        ProductType type = new ProductType();
        type.setName("API");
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
        batch.setBatchSize(new BigDecimal("25.000"));
        batch.setUomPrecision((short) 3);

        BatchContainer c = new BatchContainer();
        c.setBatch(batch);
        c.setContainerNo("DRUM-01");
        c.setSscc("AAICS6960Q018KYG0YK");
        c.setUom(uom);
        c.setTareWeight(new BigDecimal("2.000"));
        c.setGrossWeight(new BigDecimal("27.000"));
        c.setNetWeight(new BigDecimal("25.000"));
        c.setQrSignatureB64url(signer.signPayload(signer.buildCanonicalPayload(batch, c)));

        String zpl = generator.generateZpl(batch, List.of(c), "CONTROLLED COPY");
        assertThat(zpl).startsWith("^XA");
        assertThat(zpl).contains("Format No: F/QA/058/02-02");
        assertThat(zpl).contains("CONTROLLED COPY");
        assertThat(zpl).contains("^BQN,2,4^FDQA,");
        assertThat(zpl).contains("|VER=2|SIG=");
        assertThat(zpl).endsWith("^XZ\n");
    }
}
