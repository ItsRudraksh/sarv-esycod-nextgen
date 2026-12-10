package com.esycod.platform.org;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;

@Entity
@Table(name = "manufacturers")
public class Manufacturer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(name = "drug_license_no", nullable = false, length = 100)
    private String drugLicenseNo;

    @Column(name = "gst_no", length = 32)
    private String gstNo;

    @Column(name = "gs1_company_prefix", length = 32)
    private String gs1CompanyPrefix;

    @Column(name = "label_format_no", nullable = false, length = 64)
    private String labelFormatNo = "Format No: F/QA/058/02-02";

    @Column(name = "packing_format_no", length = 64)
    private String packingFormatNo;

    @Column(name = "checklist_format_no", length = 64)
    private String checklistFormatNo;

    @Column(nullable = false, columnDefinition = "text")
    private String address;

    @Column(name = "contact_no", length = 50)
    private String contactNo;

    @Column(columnDefinition = "citext")
    private String email;

    @Column(length = 255)
    private String website;

    @Column(columnDefinition = "text")
    private String remarks;

    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;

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

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDrugLicenseNo() {
        return drugLicenseNo;
    }

    public void setDrugLicenseNo(String drugLicenseNo) {
        this.drugLicenseNo = drugLicenseNo;
    }

    public String getGstNo() {
        return gstNo;
    }

    public void setGstNo(String gstNo) {
        this.gstNo = gstNo;
    }

    public String getGs1CompanyPrefix() {
        return gs1CompanyPrefix;
    }

    public void setGs1CompanyPrefix(String gs1CompanyPrefix) {
        this.gs1CompanyPrefix = gs1CompanyPrefix;
    }

    public String getLabelFormatNo() {
        return labelFormatNo;
    }

    public void setLabelFormatNo(String labelFormatNo) {
        this.labelFormatNo = labelFormatNo;
    }

    public String getPackingFormatNo() {
        return packingFormatNo;
    }

    public void setPackingFormatNo(String packingFormatNo) {
        this.packingFormatNo = packingFormatNo;
    }

    public String getChecklistFormatNo() {
        return checklistFormatNo;
    }

    public void setChecklistFormatNo(String checklistFormatNo) {
        this.checklistFormatNo = checklistFormatNo;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public String getContactNo() {
        return contactNo;
    }

    public void setContactNo(String contactNo) {
        this.contactNo = contactNo;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getWebsite() {
        return website;
    }

    public void setWebsite(String website) {
        this.website = website;
    }

    public String getRemarks() {
        return remarks;
    }

    public void setRemarks(String remarks) {
        this.remarks = remarks;
    }

    public boolean isActive() {
        return isActive;
    }

    public void setActive(boolean active) {
        isActive = active;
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
