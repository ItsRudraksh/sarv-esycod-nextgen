package com.esycod.platform.security;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.org.UserAccount;
import com.esycod.platform.org.UserAccountRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 21 CFR Part 11 login attempt tracking and 30-minute lockout enforcement after 5 failures.
 */
@Service
public class LoginAttemptService {

    public static final short MAX_FAILED_ATTEMPTS = 5;
    public static final Duration LOCK_DURATION = Duration.ofMinutes(30);

    private final UserAccountRepository userAccountRepository;
    private final AuditService auditService;

    public LoginAttemptService(UserAccountRepository userAccountRepository, AuditService auditService) {
        this.userAccountRepository = userAccountRepository;
        this.auditService = auditService;
    }

    @Transactional
    public void recordFailure(String rawEmail, String reason, HttpServletRequest request) {
        String normalizedEmail = rawEmail != null ? rawEmail.trim() : "unknown";
        Optional<UserAccount> maybeUser = userAccountRepository.findByEmailIgnoreCase(normalizedEmail);

        if (maybeUser.isEmpty()) {
            auditService.log(
                    null,
                    normalizedEmail,
                    "Unknown",
                    "AUTH",
                    normalizedEmail,
                    "LOGIN_FAILURE",
                    null,
                    Map.of("reason", reason),
                    request
            );
            return;
        }

        UserAccount user = maybeUser.get();
        short attempts = (short) (user.getFailedLoginAttempts() + 1);
        user.setFailedLoginAttempts(attempts);

        boolean lockedNow = false;
        if (attempts >= MAX_FAILED_ATTEMPTS) {
            user.setLockedUntil(Instant.now().plus(LOCK_DURATION));
            lockedNow = true;
        }
        userAccountRepository.save(user);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("reason", reason);
        details.put("failedLoginAttempts", attempts);
        if (user.getLockedUntil() != null) {
            details.put("lockedUntil", user.getLockedUntil().toString());
        }

        auditService.log(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                "AUTH",
                String.valueOf(user.getId()),
                lockedNow ? "ACCOUNT_LOCKED" : "LOGIN_FAILURE",
                null,
                details,
                request
        );
    }

    @Transactional
    public void recordBlocked(UserAccount user, String reason, HttpServletRequest request) {
        auditService.log(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                "AUTH",
                String.valueOf(user.getId()),
                "LOGIN_BLOCKED",
                null,
                Map.of("reason", reason),
                request
        );
    }

    @Transactional
    public UserAccount recordSuccess(Long userId, HttpServletRequest request) {
        UserAccount user = userAccountRepository.findById(userId)
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found: " + userId));
        user.setFailedLoginAttempts((short) 0);
        user.setLockedUntil(null);
        user.setLastLoginAt(Instant.now());
        UserAccount saved = userAccountRepository.save(user);

        auditService.log(
                saved.getId(),
                saved.getEmail(),
                saved.getDisplayName(),
                "AUTH",
                String.valueOf(saved.getId()),
                "LOGIN_SUCCESS",
                null,
                Map.of(
                        "groupCode", saved.getGroup().getCode(),
                        "departmentCode", saved.getDepartment().getCode()
                ),
                request
        );
        return saved;
    }
}
