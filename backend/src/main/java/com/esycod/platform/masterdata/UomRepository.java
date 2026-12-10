package com.esycod.platform.masterdata;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UomRepository extends JpaRepository<Uom, Long> {
    List<Uom> findAllByOrderByCodeAsc();
}
