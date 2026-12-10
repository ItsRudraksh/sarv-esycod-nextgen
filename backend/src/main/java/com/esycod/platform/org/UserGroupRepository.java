package com.esycod.platform.org;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserGroupRepository extends JpaRepository<UserGroup, Short> {
    Optional<UserGroup> findByCodeIgnoreCase(String code);
    List<UserGroup> findAllByOrderByIdAsc();
}
