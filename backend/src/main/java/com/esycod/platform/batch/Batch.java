package com.esycod.platform.batch;

import com.esycod.platform.masterdata.Product;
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
import java.time.LocalDate;

@Entity
@Table(name = "batches")
public class Batch {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(name = "batch_no", nullable = false, unique = true, length = 100)
    private String batchNo;

    @Column(name = "is_lot", nullable = false)
    private boolean isLot = false;

    @Column(name = "mfg_date", nullable = false)
    private LocalDate mfgDate;

    @Column(name = "expiry_date")
    private LocalDate expiryDate;

    @Column(name = "retest_date")
    private LocalDate retestDate;

    @Column(name = "batch_size", nullable = false, precision = 12, scale = 4)
    private BigDecimal batchSize;

    @Column(name = "balance_no", length = 64)
    private String balanceNo;

    @Column(name = "least_count", precision = 10, scale = 4)
    private BigDecimal leastCount;

    @Column(name = "uom_precision", nullable = false)
    private short uomPrecision = 3;

    @Column(name = "controlled_room", nullable = false)
    private boolean controlledRoom = false;

    @Column(name = "storage_condition", columnDefinition = "text")
    private String storageCondition;

    @Column(name = "saleorder_no", length = 100)
    private String saleorderNo;

    @Column(name = "customer_name", length = 200)
    private String customerName;

    @Column(name = "total_dispatch_qty", precision = 12, scale = 4)
    private BigDecimal totalDispatchQty;

    @Column(name = "specimen_copy", nullable = false)
    private boolean specimenCopy = false;

    @Column(name = "label_copy", nullable = false)
    private int labelCopy = 1;

    @Column(name = "outer_label", nullable = false)
    private boolean outerLabel = false;

    @Column(name = "status", nullable = false)
    private short status = BatchStatus.FOR_PRODUCTION;

    @Column(columnDefinition = "text")
    private String remarks;

    @Column(name = "prod_approved_by")
    private Long prodApprovedBy;

    @Column(name = "prod_approved_at")
    private Instant prodApprovedAt;

    @Column(name = "qa_approved_by")
    private Long qaApprovedBy;

    @Column(name = "qa_approved_at")
    private Instant qaApprovedAt;

    @Column(name = "verified_by")
    private Long verifiedBy;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "scrapped_by")
    private Long scrappedBy;

    @Column(name = "scrapped_at")
    private Instant scrappedAt;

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

    public Product getProduct() {
        return product;
    }

    public void setProduct(Product product) {
        this.product = product;
    }

    public String getBatchNo() {
        return batchNo;
    }

    public void setBatchNo(String batchNo) {
        this.batchNo = batchNo;
    }

    public boolean isLot() {
        return isLot;
    }

    public void setLot(boolean lot) {
        isLot = lot;
    }

    public LocalDate getMfgDate() {
        return mfgDate;
    }

    public void setMfgDate(LocalDate mfgDate) {
        this.mfgDate = mfgDate;
    }

    public LocalDate getExpiryDate() {
        return expiryDate;
    }

    public void setExpiryDate(LocalDate expiryDate) {
        this.expiryDate = expiryDate;
    }

    public LocalDate getRetestDate() {
        return retestDate;
    }

    public void setRetestDate(LocalDate retestDate) {
        this.retestDate = retestDate;
    }

    public BigDecimal getBatchSize() {
        return batchSize;
    }

    public void setBatchSize(BigDecimal batchSize) {
        this.batchSize = batchSize;
    }

    public String getBalanceNo() {
        return balanceNo;
    }

    public void setBalanceNo(String balanceNo) {
        this.balanceNo = balanceNo;
    }

    public BigDecimal getLeastCount() {
        return leastCount;
    }

    public void setLeastCount(BigDecimal leastCount) {
        this.leastCount = leastCount;
    }

    public short getUomPrecision() {
        return uomPrecision;
    }

    public void setUomPrecision(short uomPrecision) {
        this.uomPrecision = uomPrecision;
    }

    public boolean isControlledRoom() {
        return controlledRoom;
    }

    public void setControlledRoom(boolean controlledRoom) {
        this.controlledRoom = controlledRoom;
    }

    public String getStorageCondition() {
        return storageCondition;
    }

    public void setStorageCondition(String storageCondition) {
        this.storageCondition = storageCondition;
    }

    public String getSaleorderNo() {
        return saleorderNo;
    }

    public void setSaleorderNo(String saleorderNo) {
        this.saleorderNo = saleorderNo;
    }

    public String getCustomerName() {
        return customerName;
    }

    public void setCustomerName(String customerName) {
        this.customerName = customerName;
    }

    public BigDecimal getTotalDispatchQty() {
        return totalDispatchQty;
    }

    public void setTotalDispatchQty(BigDecimal totalDispatchQty) {
        this.totalDispatchQty = totalDispatchQty;
    }

    public boolean isSpecimenCopy() {
        return specimenCopy;
    }

    public void setSpecimenCopy(boolean specimenCopy) {
        this.specimenCopy = specimenCopy;
    }

    public int getLabelCopy() {
        return labelCopy;
    }

    public void setLabelCopy(int labelCopy) {
        this.labelCopy = labelCopy;
    }

    public boolean isOuterLabel() {
        return outerLabel;
    }

    public void setOuterLabel(boolean outerLabel) {
        this.outerLabel = outerLabel;
    }

    public short getStatus() {
        return status;
    }

    public void setStatus(short status) {
        this.status = status;
    }

    public String getRemarks() {
        return remarks;
    }

    public void setRemarks(String remarks) {
        this.remarks = remarks;
    }

    public Long getProdApprovedBy() {
        return prodApprovedBy;
    }

    public void setProdApprovedBy(Long prodApprovedBy) {
        this.prodApprovedBy = prodApprovedBy;
    }

    public Instant getProdApprovedAt() {
        return prodApprovedAt;
    }

    public void setProdApprovedAt(Instant prodApprovedAt) {
        this.prodApprovedAt = prodApprovedAt;
    }

    public Long getQaApprovedBy() {
        return qaApprovedBy;
    }

    public void setQaApprovedBy(Long qaApprovedBy) {
        this.qaApprovedBy = qaApprovedBy;
    }

    public Instant getQaApprovedAt() {
        return qaApprovedAt;
    }

    public void setQaApprovedAt(Instant qaApprovedAt) {
        this.qaApprovedAt = qaApprovedAt;
    }

    public Long getVerifiedBy() {
        return verifiedBy;
    }

    public void setVerifiedBy(Long verifiedBy) {
        this.verifiedBy = verifiedBy;
    }

    public Instant getVerifiedAt() {
        return verifiedAt;
    }

    public void setVerifiedAt(Instant verifiedAt) {
        this.verifiedAt = verifiedAt;
    }

    public Long getScrappedBy() {
        return scrappedBy;
    }

    public void setScrappedBy(Long scrappedBy) {
        this.scrappedBy = scrappedBy;
    }

    public Instant getScrappedAt() {
        return scrappedAt;
    }

    public void setScrappedAt(Instant scrappedAt) {
        this.scrappedAt = scrappedAt;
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
