package com.esycod.platform.masterdata;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductRepository extends JpaRepository<Product, Long> {

    boolean existsByUpic(String upic);

    List<Product> findAllByOrderByNameAsc();

    @Query("""
            SELECT p FROM Product p
            WHERE LOWER(p.name) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(p.code) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(p.upic) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(COALESCE(p.casNo, '')) LIKE LOWER(CONCAT('%', :q, '%'))
            ORDER BY p.name ASC
            """)
    List<Product> search(@Param("q") String q);
}
