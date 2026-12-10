package com.esycod.platform.security;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

@Component("perm")
public class PermissionEvaluatorBean {

    public boolean isAdmin(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        return user != null && "ADMIN".equalsIgnoreCase(user.getGroupCode());
    }

    public boolean isManager(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        return user != null && "MANAGER".equalsIgnoreCase(user.getGroupCode());
    }

    public boolean isManagerOrAdmin(Authentication authentication) {
        return isAdmin(authentication) || isManager(authentication);
    }

    public boolean canApproveProduct(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        return user != null && ("ADMIN".equalsIgnoreCase(user.getGroupCode()) || user.isCanApproveProduct());
    }

    public boolean canAddChecklist(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        return user != null && ("ADMIN".equalsIgnoreCase(user.getGroupCode()) || user.isCanAddChecklist());
    }

    public boolean canPrintLabel(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        return user != null && ("ADMIN".equalsIgnoreCase(user.getGroupCode()) || user.isCanPrintLabel());
    }

    public boolean canPrintPacking(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        return user != null && ("ADMIN".equalsIgnoreCase(user.getGroupCode()) || user.isCanPrintPacking());
    }

    public boolean canManageBatch(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        if (user == null) {
            return false;
        }
        String groupCode = user.getGroupCode();
        return "ADMIN".equalsIgnoreCase(groupCode)
                || "MANAGER".equalsIgnoreCase(groupCode)
                || "EMPLOYEE".equalsIgnoreCase(groupCode);
    }

    public boolean canApproveBatchQa(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        if (user == null) {
            return false;
        }
        if ("ADMIN".equalsIgnoreCase(user.getGroupCode()) || user.isCanApproveProduct()) {
            return true;
        }
        return "MANAGER".equalsIgnoreCase(user.getGroupCode())
                && "QUALITY".equalsIgnoreCase(user.getDepartmentCode());
    }

    public boolean canScrapBatch(Authentication authentication) {
        return isManagerOrAdmin(authentication);
    }

    private EsycodUserDetails extractUser(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return null;
        }
        Object principal = authentication.getPrincipal();
        if (principal instanceof EsycodUserDetails userDetails) {
            return userDetails;
        }
        return null;
    }
}
