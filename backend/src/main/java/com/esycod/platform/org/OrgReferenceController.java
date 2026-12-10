package com.esycod.platform.org;

import java.util.List;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class OrgReferenceController {

    private final DepartmentRepository departmentRepository;
    private final UserGroupRepository userGroupRepository;

    public OrgReferenceController(
            DepartmentRepository departmentRepository,
            UserGroupRepository userGroupRepository
    ) {
        this.departmentRepository = departmentRepository;
        this.userGroupRepository = userGroupRepository;
    }

    @GetMapping("/departments")
    @Transactional(readOnly = true)
    public List<DepartmentDto> departments() {
        return departmentRepository.findAllByOrderByNameAsc().stream()
                .map(d -> new DepartmentDto(d.getId(), d.getCode(), d.getName(), d.isActive()))
                .toList();
    }

    @GetMapping("/groups")
    @Transactional(readOnly = true)
    public List<UserGroupDto> groups() {
        return userGroupRepository.findAllByOrderByIdAsc().stream()
                .map(g -> new UserGroupDto(g.getId(), g.getCode(), g.getName(), g.getDescription()))
                .toList();
    }

    public record DepartmentDto(Long id, String code, String name, boolean isActive) {
    }

    public record UserGroupDto(Short id, String code, String name, String description) {
    }
}
