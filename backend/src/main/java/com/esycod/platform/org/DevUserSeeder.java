package com.esycod.platform.org;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("dev")
public class DevUserSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DevUserSeeder.class);
    private static final String DEV_PASSWORD = "SarvDev@2026!";

    private final UserAccountRepository userAccountRepository;
    private final UserGroupRepository userGroupRepository;
    private final DepartmentRepository departmentRepository;
    private final PasswordEncoder passwordEncoder;

    public DevUserSeeder(
            UserAccountRepository userAccountRepository,
            UserGroupRepository userGroupRepository,
            DepartmentRepository departmentRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userAccountRepository = userAccountRepository;
        this.userGroupRepository = userGroupRepository;
        this.departmentRepository = departmentRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (userAccountRepository.count() > 0) {
            return;
        }

        UserGroup admin = requireGroup("ADMIN");
        UserGroup manager = requireGroup("MANAGER");
        UserGroup employee = requireGroup("EMPLOYEE");
        UserGroup viewOnly = requireGroup("VIEW_ONLY");

        Department itSupport = requireDepartment("IT_SUPPORT");
        Department quality = requireDepartment("QUALITY");
        Department production = requireDepartment("PRODUCTION");
        Department dispatch = requireDepartment("DISPATCH");

        String encodedPassword = passwordEncoder.encode(DEV_PASSWORD);

        List<UserAccount> seedUsers = List.of(
                buildUser("itsupport@sarvbiolabs.com", "IT Support Admin", encodedPassword, admin, itSupport,
                        true, true, true, true, true, true),
                buildUser("qa@sarvbiolabs.com", "QA Manager", encodedPassword, manager, quality,
                        true, false, true, true, true, false),
                buildUser("works@sarvbiolabs.com", "Works Manager", encodedPassword, manager, production,
                        false, false, false, true, true, false),
                buildUser("production@sarvbiolabs.com", "Production Operator", encodedPassword, employee, production,
                        false, false, false, false, false, false),
                buildUser("dispatch@sarvbiolabs.com", "Dispatch Viewer", encodedPassword, viewOnly, dispatch,
                        false, false, false, false, false, false)
        );

        userAccountRepository.saveAll(seedUsers);
        log.info("Seeded {} development Sarv Biolabs accounts.", seedUsers.size());
    }

    private UserGroup requireGroup(String code) {
        return userGroupRepository.findByCodeIgnoreCase(code)
                .orElseThrow(() -> new IllegalStateException("Missing seeded user_group: " + code));
    }

    private Department requireDepartment(String code) {
        return departmentRepository.findByCodeIgnoreCase(code)
                .orElseThrow(() -> new IllegalStateException("Missing seeded department: " + code));
    }

    private UserAccount buildUser(
            String email,
            String displayName,
            String passwordHash,
            UserGroup group,
            Department department,
            boolean canApproveProduct,
            boolean canApproveCustomer,
            boolean canAddChecklist,
            boolean canPrintPacking,
            boolean canPrintLabel,
            boolean canApproveCoa
    ) {
        UserAccount user = new UserAccount();
        user.setEmail(email);
        user.setDisplayName(displayName);
        user.setPasswordHash(passwordHash);
        user.setGroup(group);
        user.setDepartment(department);
        user.setCanApproveProduct(canApproveProduct);
        user.setCanApproveCustomer(canApproveCustomer);
        user.setCanAddChecklist(canAddChecklist);
        user.setCanPrintPacking(canPrintPacking);
        user.setCanPrintLabel(canPrintLabel);
        user.setCanApproveCoa(canApproveCoa);
        user.setActive(true);
        return user;
    }
}
