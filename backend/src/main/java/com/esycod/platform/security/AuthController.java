package com.esycod.platform.security;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.org.UserAccount;
import com.esycod.platform.org.UserAccountRepository;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import org.springframework.security.authentication.AccountExpiredException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository;
    private final UserAccountRepository userAccountRepository;
    private final LoginAttemptService loginAttemptService;
    private final AuditService auditService;
    private final PasswordEncoder passwordEncoder;

    public AuthController(
            AuthenticationManager authenticationManager,
            SecurityContextRepository securityContextRepository,
            UserAccountRepository userAccountRepository,
            LoginAttemptService loginAttemptService,
            AuditService auditService,
            PasswordEncoder passwordEncoder
    ) {
        this.authenticationManager = authenticationManager;
        this.securityContextRepository = securityContextRepository;
        this.userAccountRepository = userAccountRepository;
        this.loginAttemptService = loginAttemptService;
        this.auditService = auditService;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken token) {
        // Accessing token.getToken() forces Spring Security to materialize the XSRF-TOKEN cookie
        token.getToken();
        return Map.of("status", "ok");
    }

    @PostMapping("/login")
    public UserProfileDto login(
            @Valid @RequestBody LoginRequest body,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        String email = body.email().trim();
        Optional<UserAccount> existingUser = userAccountRepository.findByEmailIgnoreCase(email);

        if (existingUser.isPresent()) {
            UserAccount candidate = existingUser.get();
            if (!candidate.isActive()) {
                loginAttemptService.recordBlocked(candidate, "Account is inactive", request);
                throw new DisabledException("Account is inactive. Contact an administrator.");
            }
            if (candidate.getExpireOn() != null && !candidate.getExpireOn().isAfter(Instant.now())) {
                loginAttemptService.recordBlocked(candidate, "Account has expired", request);
                throw new AccountExpiredException("Account has expired. Contact an administrator.");
            }
            if (candidate.getLockedUntil() != null && candidate.getLockedUntil().isAfter(Instant.now())) {
                loginAttemptService.recordBlocked(candidate, "Account is temporarily locked", request);
                throw new LockedException("Account is temporarily locked due to failed login attempts. Try again later or contact an administrator.");
            }
        }

        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(email, body.password())
            );
        } catch (BadCredentialsException ex) {
            loginAttemptService.recordFailure(email, "Invalid credentials", request);
            throw new BadCredentialsException("Invalid email or password.");
        }

        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, request, response);

        EsycodUserDetails principal = (EsycodUserDetails) authentication.getPrincipal();
        UserAccount updatedUser = loginAttemptService.recordSuccess(principal.getId(), request);
        return UserProfileDto.from(updatedUser);
    }

    @PostMapping("/logout")
    public Map<String, String> logout(
            @AuthenticationPrincipal EsycodUserDetails principal,
            HttpServletRequest request
    ) {
        if (principal != null) {
            auditService.log(
                    principal.getId(),
                    principal.getEmail(),
                    principal.getDisplayName(),
                    "AUTH",
                    String.valueOf(principal.getId()),
                    "LOGOUT",
                    null,
                    Map.of("status", "logged_out"),
                    request
            );
        }
        SecurityContextHolder.clearContext();
        HttpSession session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        return Map.of("status", "logged_out");
    }

    @GetMapping("/me")
    public UserProfileDto me(@AuthenticationPrincipal EsycodUserDetails principal) {
        UserAccount user = userAccountRepository.findById(principal.getId())
                .orElseThrow(() -> new EntityNotFoundException("User account not found"));
        return UserProfileDto.from(user);
    }

    @PostMapping("/reauth")
    public ReauthResponse reauth(
            @AuthenticationPrincipal EsycodUserDetails principal,
            @Valid @RequestBody ReauthRequest body,
            HttpServletRequest request
    ) {
        UserAccount user = userAccountRepository.findById(principal.getId())
                .orElseThrow(() -> new EntityNotFoundException("User account not found"));

        if (!passwordEncoder.matches(body.password(), user.getPasswordHash())) {
            auditService.log(
                    user.getId(),
                    user.getEmail(),
                    user.getDisplayName(),
                    "AUTH",
                    String.valueOf(user.getId()),
                    "REAUTH_FAILURE",
                    null,
                    Map.of("reason", "Invalid password during re-authentication"),
                    request
            );
            throw new BadCredentialsException("Invalid password.");
        }

        Instant verifiedAt = Instant.now();
        auditService.log(
                user.getId(),
                user.getEmail(),
                user.getDisplayName(),
                "AUTH",
                String.valueOf(user.getId()),
                "REAUTH_SUCCESS",
                null,
                Map.of("verifiedAt", verifiedAt.toString()),
                request
        );
        return new ReauthResponse(true, verifiedAt);
    }

    public record LoginRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Valid email address is required")
            String email,
            @NotBlank(message = "Password is required")
            String password
    ) {
    }

    public record ReauthRequest(
            @NotBlank(message = "Password is required")
            String password
    ) {
    }

    public record ReauthResponse(
            boolean verified,
            Instant verifiedAt
    ) {
    }
}
