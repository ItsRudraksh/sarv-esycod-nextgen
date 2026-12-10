package com.esycod.platform.batch;

import com.esycod.platform.masterdata.Uom;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "batch_containers")
public class BatchContainer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "batch_id", nullable = false)
    private Batch batch;

    @Column(name = "container_type", nullable = false)
    private short containerType;

    @Column(name = "seal_no", length = 100)
    private String sealNo;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "uom_id", nullable = false)
    private Uom uom;

    @Column(name = "container_no", nullable = false, length = 64)
    private String containerNo;

    @Column(name = "container_size", length = 64)
    private String containerSize;

    @Column(name = "container_ar_no", length = 100)
    private String containerArNo;

    @Column(name = "tare_weight", nullable = false, precision = 12, scale = 4)
    private BigDecimal tareWeight;

    @Column(name = "gross_weight", nullable = false, precision = 12, scale = 4)
    private BigDecimal grossWeight;

    @Column(name = "net_weight", nullable = false, precision = 12, scale = 4)
    private BigDecimal netWeight;

    @Column(name = "gross_weight_qa", precision = 12, scale = 4)
    private BigDecimal grossWeightQa;

    @Column(name = "inner_bag", length = 64)
    private String innerBag;

    @Column(name = "middle_bag", length = 64)
    private String middleBag;

    @Column(name = "outer_bag", length = 64)
    private String outerBag;

    @Column(nullable = false, unique = true, columnDefinition = "bpchar(19)", length = 19)
    private String sscc;

    @Column(name = "qr_signature_b64url", length = 128)
    private String qrSignatureB64url;

    @Column(name = "qr_key_id", length = 32)
    private String qrKeyId;

    @Column(name = "is_approved", nullable = false)
    private boolean isApproved = false;

    @Column(name = "is_scrapped", nullable = false)
    private boolean isScrapped = false;

    @Column(name = "scrap_reason", columnDefinition = "text")
    private String scrapReason;

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_by")
    private Long updatedBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(nullable = false)
    private Long version = 0L;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Batch getBatch() {
        return batch;
    }

    public void setBatch(Batch batch) {
        this.batch = batch;
    }

    public short getContainerType() {
        return containerType;
    }

    public void setContainerType(short containerType) {
        this.containerType = containerType;
    }

    public String getSealNo() {
        return sealNo;
    }

    public void setSealNo(String sealNo) {
        this.sealNo = sealNo;
    }

    public Uom getUom() {
        return uom;
    }

    public void setUom(Uom uom) {
        this.uom = uom;
    }

    public String getContainerNo() {
        return containerNo;
    }

    public void setContainerNo(String containerNo) {
        this.containerNo = containerNo;
    }

    public String getContainerSize() {
        return containerSize;
    }

    public void setContainerSize(String containerSize) {
        this.containerSize = containerSize;
    }

    public String getContainerArNo() {
        return containerArNo;
    }

    public void setContainerArNo(String containerArNo) {
        this.containerArNo = containerArNo;
    }

    public BigDecimal getTareWeight() {
        return tareWeight;
    }

    public void setTareWeight(BigDecimal tareWeight) {
        this.tareWeight = tareWeight;
    }

    public BigDecimal getGrossWeight() {
        return grossWeight;
    }

    public void setGrossWeight(BigDecimal grossWeight) {
        this.grossWeight = grossWeight;
    }

    public BigDecimal getNetWeight() {
        return netWeight;
    }

    public void setNetWeight(BigDecimal netWeight) {
        this.netWeight = netWeight;
    }

    public BigDecimal getGrossWeightQa() {
        return grossWeightQa;
    }

    public void setGrossWeightQa(BigDecimal grossWeightQa) {
        this.grossWeightQa = grossWeightQa;
    }

    public String getInnerBag() {
        return innerBag;
    }

    public void setInnerBag(String innerBag) {
        this.innerBag = innerBag;
    }

    public String getMiddleBag() {
        return middleBag;
    }

    public void setMiddleBag(String middleBag) {
        this.middleBag = middleBag;
    }

    public String getOuterBag() {
        return outerBag;
    }

    public void setOuterBag(String outerBag) {
        this.outerBag = outerBag;
    }

    public String getSscc() {
        return sscc;
    }

    public void setSscc(String sscc) {
        this.sscc = sscc;
    }

    public String getQrSignatureB64url() {
        return qrSignatureB64url;
    }

    public void setQrSignatureB64url(String qrSignatureB64url) {
        this.qrSignatureB64url = qrSignatureB64url;
    }

    public String getQrKeyId() {
        return qrKeyId;
    }

    public void setQrKeyId(String qrKeyId) {
        this.qrKeyId = qrKeyId;
    }

    public boolean isApproved() {
        return isApproved;
    }

    public void setApproved(boolean approved) {
        isApproved = approved;
    }

    public boolean isScrapped() {
        return isScrapped;
    }

    public void setScrapped(boolean scrapped) {
        isScrapped = scrapped;
    }

    public String getScrapReason() {
        return scrapReason;
    }

    public void setScrapReason(String scrapReason) {
        this.scrapReason = scrapReason;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(Long createdBy) {
        this.createdBy = createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Long getUpdatedBy() {
        return updatedBy;
    }

    public void setUpdatedBy(Long updatedBy) {
        this.updatedBy = updatedBy;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }

    public Long getVersion() {
        return version;
    }

    public void setVersion(Long version) {
        this.version = version;
    }
}
