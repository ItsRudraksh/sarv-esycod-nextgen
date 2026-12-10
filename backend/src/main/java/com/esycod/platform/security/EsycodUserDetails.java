package com.esycod.platform.security;

import com.esycod.platform.org.UserAccount;
import java.io.Serial;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

public class EsycodUserDetails implements UserDetails {

    @Serial
    private static final long serialVersionUID = 1L;

    private final Long id;
    private final String email;
    private final String displayName;
    private final String passwordHash;
    private final Short groupId;
    private final String groupCode;
    private final String groupName;
    private final Long departmentId;
    private final String departmentCode;
    private final String departmentName;
    private final boolean canApproveProduct;
    private final boolean canApproveCustomer;
    private final boolean canAddChecklist;
    private final boolean canPrintPacking;
    private final boolean canPrintLabel;
    private final boolean canApproveCoa;
    private final boolean active;
    private final Instant expireOn;
    private final Instant lockedUntil;
    private final boolean mustChangePassword;

    public EsycodUserDetails(UserAccount user) {
        this.id = user.getId();
        this.email = user.getEmail();
        this.displayName = user.getDisplayName();
        this.passwordHash = user.getPasswordHash();
        this.groupId = user.getGroup().getId();
        this.groupCode = user.getGroup().getCode();
        this.groupName = user.getGroup().getName();
        this.departmentId = user.getDepartment().getId();
        this.departmentCode = user.getDepartment().getCode();
        this.departmentName = user.getDepartment().getName();
        this.canApproveProduct = user.isCanApproveProduct();
        this.canApproveCustomer = user.isCanApproveCustomer();
        this.canAddChecklist = user.isCanAddChecklist();
        this.canPrintPacking = user.isCanPrintPacking();
        this.canPrintLabel = user.isCanPrintLabel();
        this.canApproveCoa = user.isCanApproveCoa();
        this.active = user.isActive();
        this.expireOn = user.getExpireOn();
        this.lockedUntil = user.getLockedUntil();
        this.mustChangePassword = user.isMustChangePassword();
    }

    public Long getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getDisplayName() {
        return displayName;
    }

    public Short getGroupId() {
        return groupId;
    }

    public String getGroupCode() {
        return groupCode;
    }

    public String getGroupName() {
        return groupName;
    }

    public Long getDepartmentId() {
        return departmentId;
    }

    public String getDepartmentCode() {
        return departmentCode;
    }

    public String getDepartmentName() {
        return departmentName;
    }

    public boolean isCanApproveProduct() {
        return canApproveProduct;
    }

    public boolean isCanApproveCustomer() {
        return canApproveCustomer;
    }

    public boolean isCanAddChecklist() {
        return canAddChecklist;
    }

    public boolean isCanPrintPacking() {
        return canPrintPacking;
    }

    public boolean isCanPrintLabel() {
        return canPrintLabel;
    }

    public boolean isCanApproveCoa() {
        return canApproveCoa;
    }

    public Instant getExpireOn() {
        return expireOn;
    }

    public Instant getLockedUntil() {
        return lockedUntil;
    }

    public boolean isMustChangePassword() {
        return mustChangePassword;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + groupCode));
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public boolean isAccountNonExpired() {
        return expireOn == null || expireOn.isAfter(Instant.now());
    }

    @Override
    public boolean isAccountNonLocked() {
        return lockedUntil == null || !lockedUntil.isAfter(Instant.now());
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return active;
    }
}
