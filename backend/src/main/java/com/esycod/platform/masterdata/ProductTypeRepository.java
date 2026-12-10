package com.esycod.platform.masterdata;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductTypeRepository extends JpaRepository<ProductType, Long> {
    List<ProductType> findAllByOrderByNameAsc();
}
