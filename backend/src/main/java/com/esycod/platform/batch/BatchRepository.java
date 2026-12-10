package com.esycod.platform.batch;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface BatchRepository extends JpaRepository<Batch, Long>, JpaSpecificationExecutor<Batch> {

    boolean existsByBatchNoIgnoreCase(String batchNo);

    Optional<Batch> findByBatchNoIgnoreCase(String batchNo);

    List<Batch> findAllByOrderByCreatedAtDesc();
}
