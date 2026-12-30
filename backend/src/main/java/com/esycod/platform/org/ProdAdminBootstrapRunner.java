package com.esycod.platform.org;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("prod")
@Order(10)
public class ProdAdminBootstrapRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(ProdAdminBootstrapRunner.class);

    private final UserAccountRepository userAccountRepository;
    private final UserGroupRepository userGroupRepository;
    private final DepartmentRepository departmentRepository;
    private final PasswordEncoder passwordEncoder;
    private final String adminEmail;
    private final String adminName;
    private final String adminPassword;

    public ProdAdminBootstrapRunner(
            UserAccountRepository userAccountRepository,
            UserGroupRepository userGroupRepository,
            DepartmentRepository departmentRepository,
            PasswordEncoder passwordEncoder,
            @Value("${esycod.bootstrap.admin-email:}") String adminEmail,
            @Value("${esycod.bootstrap.admin-name:IT Support Admin}") String adminName,
            @Value("${esycod.bootstrap.admin-password:}") String adminPassword
    ) {
        this.userAccountRepository = userAccountRepository;
        this.userGroupRepository = userGroupRepository;
        this.departmentRepository = departmentRepository;
        this.passwordEncoder = passwordEncoder;
        this.adminEmail = adminEmail != null ? adminEmail.trim() : "";
        this.adminName = (adminName != null && !adminName.isBlank()) ? adminName.trim() : "IT Support Admin";
        this.adminPassword = adminPassword != null ? adminPassword : "";
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (userAccountRepository.count() > 0) {
            return;
        }
        if (adminEmail.isBlank() || adminPassword.length() < 12) {
            log.warn("No users exist in production database and esycod.bootstrap.admin-email / admin-password (min 12 chars) are not configured.");
            return;
        }

        UserGroup adminGroup = userGroupRepository.findByCodeIgnoreCase("ADMIN")
                .orElseThrow(() -> new IllegalStateException("Missing seeded user_group: ADMIN"));
        Department itSupport = departmentRepository.findByCodeIgnoreCase("IT_SUPPORT")
                .orElseThrow(() -> new IllegalStateException("Missing seeded department: IT_SUPPORT"));

        UserAccount admin = new UserAccount();
        admin.setEmail(adminEmail);
        admin.setDisplayName(adminName);
        admin.setPasswordHash(passwordEncoder.encode(adminPassword));
        admin.setGroup(adminGroup);
        admin.setDepartment(itSupport);
        admin.setCanApproveProduct(true);
        admin.setCanApproveCustomer(true);
        admin.setCanAddChecklist(true);
        admin.setCanPrintPacking(true);
        admin.setCanPrintLabel(true);
        admin.setCanApproveCoa(true);
        admin.setActive(true);

        userAccountRepository.save(admin);
        log.info("Bootstrapped initial production ADMIN account '{}'. Remove esycod.bootstrap.admin-password from config after first login.", adminEmail);
    }
}
