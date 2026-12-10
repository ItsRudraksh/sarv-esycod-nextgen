package com.esycod.platform.security;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

@Component("perm")
public class PermissionEvaluatorBean {

    public boolean isAdmin(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        return user != null && "ADMIN".equalsIgnoreCase(user.getGroupCode());
    }

    public boolean isManagerOrAdmin(Authentication authentication) {
        EsycodUserDetails user = extractUser(authentication);
        if (user == null) {
            return false;
        }
        return "ADMIN".equalsIgnoreCase(user.getGroupCode())
                || "MANAGER".equalsIgnoreCase(user.getGroupCode());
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
