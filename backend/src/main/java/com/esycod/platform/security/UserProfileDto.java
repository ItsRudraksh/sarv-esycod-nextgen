package com.esycod.platform.security;

import com.esycod.platform.org.UserAccount;
import java.time.Instant;

public record UserProfileDto(
        Long id,
        String email,
        String displayName,
        Short groupId,
        String groupCode,
        String groupName,
        Long departmentId,
        String departmentCode,
        String departmentName,
        boolean canApproveProduct,
        boolean canApproveCustomer,
        boolean canAddChecklist,
        boolean canPrintPacking,
        boolean canPrintLabel,
        boolean canApproveCoa,
        boolean isActive,
        Instant expireOn,
        boolean mustChangePassword,
        Instant lastLoginAt
) {
    public static UserProfileDto from(UserAccount user) {
        return new UserProfileDto(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                user.getGroup().getId(),
                user.getGroup().getCode(),
                user.getGroup().getName(),
                user.getDepartment().getId(),
                user.getDepartment().getCode(),
                user.getDepartment().getName(),
                user.isCanApproveProduct(),
                user.isCanApproveCustomer(),
                user.isCanAddChecklist(),
                user.isCanPrintPacking(),
                user.isCanPrintLabel(),
                user.isCanApproveCoa(),
                user.isActive(),
                user.getExpireOn(),
                user.isMustChangePassword(),
                user.getLastLoginAt()
        );
    }
}
