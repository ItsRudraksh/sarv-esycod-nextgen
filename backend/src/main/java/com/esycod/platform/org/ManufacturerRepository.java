package com.esycod.platform.org;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ManufacturerRepository extends JpaRepository<Manufacturer, Long> {
    List<Manufacturer> findAllByOrderByNameAsc();
}
