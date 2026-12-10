package com.esycod.platform.org;

import com.esycod.platform.audit.AuditService;
import com.esycod.platform.common.TextSanitizer;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.persistence.EntityNotFoundException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users")
@PreAuthorize("@perm.isAdmin(authentication)")
public class UserController {

    private final UserAccountRepository userAccountRepository;
    private final UserGroupRepository userGroupRepository;
    private final DepartmentRepository departmentRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    public UserController(
            UserAccountRepository userAccountRepository,
            UserGroupRepository userGroupRepository,
            DepartmentRepository departmentRepository,
            PasswordEncoder passwordEncoder,
            AuditService auditService
    ) {
        this.userAccountRepository = userAccountRepository;
        this.userGroupRepository = userGroupRepository;
        this.departmentRepository = departmentRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<UserSummaryDto> list() {
        return userAccountRepository.findAllByOrderByIdAsc().stream()
                .map(UserSummaryDto::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public UserSummaryDto create(
            @Valid @RequestBody CreateUserRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        String email = TextSanitizer.requireNonBlankPlainText(req.email(), "email");
        if (userAccountRepository.existsByEmailIgnoreCase(email)) {
            throw new IllegalArgumentException("A user with this email already exists.");
        }

        UserGroup group = userGroupRepository.findById(req.groupId())
                .orElseThrow(() -> new EntityNotFoundException("User group not found: " + req.groupId()));
        Department department = departmentRepository.findById(req.departmentId())
                .orElseThrow(() -> new EntityNotFoundException("Department not found: " + req.departmentId()));

        UserAccount user = new UserAccount();
        user.setEmail(email);
        user.setDisplayName(TextSanitizer.requireNonBlankPlainText(req.displayName(), "displayName"));
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setGroup(group);
        user.setDepartment(department);
        user.setCanApproveProduct(Boolean.TRUE.equals(req.canApproveProduct()));
        user.setCanApproveCustomer(Boolean.TRUE.equals(req.canApproveCustomer()));
        user.setCanAddChecklist(Boolean.TRUE.equals(req.canAddChecklist()));
        user.setCanPrintPacking(Boolean.TRUE.equals(req.canPrintPacking()));
        user.setCanPrintLabel(Boolean.TRUE.equals(req.canPrintLabel()));
        user.setCanApproveCoa(Boolean.TRUE.equals(req.canApproveCoa()));
        user.setActive(req.isActive() == null || req.isActive());
        user.setExpireOn(req.expireOn());
        user.setMustChangePassword(Boolean.TRUE.equals(req.mustChangePassword()));
        user.setCreatedBy(actor.getId());
        user.setUpdatedBy(actor.getId());

        UserAccount saved = userAccountRepository.save(user);
        UserSummaryDto dto = UserSummaryDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "USER", String.valueOf(saved.getId()), "CREATE",
                null, dto, request
        );
        return dto;
    }

    @PutMapping("/{id}")
    @Transactional
    public UserSummaryDto update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateUserRequest req,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        UserAccount user = userAccountRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("User not found: " + id));
        UserSummaryDto before = UserSummaryDto.from(user);

        if (req.displayName() != null) {
            user.setDisplayName(TextSanitizer.requireNonBlankPlainText(req.displayName(), "displayName"));
        }
        if (req.groupId() != null) {
            UserGroup group = userGroupRepository.findById(req.groupId())
                    .orElseThrow(() -> new EntityNotFoundException("User group not found: " + req.groupId()));
            user.setGroup(group);
        }
        if (req.departmentId() != null) {
            Department department = departmentRepository.findById(req.departmentId())
                    .orElseThrow(() -> new EntityNotFoundException("Department not found: " + req.departmentId()));
            user.setDepartment(department);
        }
        if (req.canApproveProduct() != null) {
            user.setCanApproveProduct(req.canApproveProduct());
        }
        if (req.canApproveCustomer() != null) {
            user.setCanApproveCustomer(req.canApproveCustomer());
        }
        if (req.canAddChecklist() != null) {
            user.setCanAddChecklist(req.canAddChecklist());
        }
        if (req.canPrintPacking() != null) {
            user.setCanPrintPacking(req.canPrintPacking());
        }
        if (req.canPrintLabel() != null) {
            user.setCanPrintLabel(req.canPrintLabel());
        }
        if (req.canApproveCoa() != null) {
            user.setCanApproveCoa(req.canApproveCoa());
        }
        if (req.isActive() != null) {
            user.setActive(req.isActive());
        }
        if (Boolean.TRUE.equals(req.clearExpireOn())) {
            user.setExpireOn(null);
        } else if (req.expireOn() != null) {
            user.setExpireOn(req.expireOn());
        }
        if (req.mustChangePassword() != null) {
            user.setMustChangePassword(req.mustChangePassword());
        }
        user.setUpdatedBy(actor.getId());

        UserAccount saved = userAccountRepository.save(user);
        UserSummaryDto after = UserSummaryDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "USER", String.valueOf(saved.getId()), "UPDATE",
                before, after, request
        );
        return after;
    }

    @PostMapping("/{id}/unlock")
    @Transactional
    public UserSummaryDto unlock(
            @PathVariable Long id,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        UserAccount user = userAccountRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("User not found: " + id));
        Map<String, Object> before = Map.of(
                "failedLoginAttempts", user.getFailedLoginAttempts(),
                "lockedUntil", user.getLockedUntil() != null ? user.getLockedUntil().toString() : ""
        );

        user.setFailedLoginAttempts((short) 0);
        user.setLockedUntil(null);
        user.setUpdatedBy(actor.getId());
        UserAccount saved = userAccountRepository.save(user);
        UserSummaryDto after = UserSummaryDto.from(saved);

        auditService.log(
                actor.getId(), actor.getEmail(), actor.getDisplayName(),
                "USER", String.valueOf(saved.getId()), "UNLOCK",
                before,
                Map.of("failedLoginAttempts", 0, "lockedUntil", ""),
                request
        );
        return after;
    }

    public record CreateUserRequest(
            @NotBlank @Email @Size(max = 255) String email,
            @NotBlank @Size(max = 150) String displayName,
            @NotBlank @Size(min = 10, max = 128) String password,
            @NotNull Short groupId,
            @NotNull Long departmentId,
            Boolean canApproveProduct,
            Boolean canApproveCustomer,
            Boolean canAddChecklist,
            Boolean canPrintPacking,
            Boolean canPrintLabel,
            Boolean canApproveCoa,
            Boolean isActive,
            Instant expireOn,
            Boolean mustChangePassword
    ) {
    }

    public record UpdateUserRequest(
            @Size(max = 150) String displayName,
            Short groupId,
            Long departmentId,
            Boolean canApproveProduct,
            Boolean canApproveCustomer,
            Boolean canAddChecklist,
            Boolean canPrintPacking,
            Boolean canPrintLabel,
            Boolean canApproveCoa,
            Boolean isActive,
            Instant expireOn,
            Boolean clearExpireOn,
            Boolean mustChangePassword
    ) {
    }

    public record UserSummaryDto(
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
            short failedLoginAttempts,
            Instant lockedUntil,
            boolean mustChangePassword,
            Instant lastLoginAt,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static UserSummaryDto from(UserAccount u) {
            return new UserSummaryDto(
                    u.getId(),
                    u.getEmail(),
                    u.getDisplayName(),
                    u.getGroup().getId(),
                    u.getGroup().getCode(),
                    u.getGroup().getName(),
                    u.getDepartment().getId(),
                    u.getDepartment().getCode(),
                    u.getDepartment().getName(),
                    u.isCanApproveProduct(),
                    u.isCanApproveCustomer(),
                    u.isCanAddChecklist(),
                    u.isCanPrintPacking(),
                    u.isCanPrintLabel(),
                    u.isCanApproveCoa(),
                    u.isActive(),
                    u.getExpireOn(),
                    u.getFailedLoginAttempts(),
                    u.getLockedUntil(),
                    u.isMustChangePassword(),
                    u.getLastLoginAt(),
                    u.getCreatedAt(),
                    u.getUpdatedAt()
            );
        }
    }
}
