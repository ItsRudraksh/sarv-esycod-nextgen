package com.esycod.platform.batch;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BatchContainerRepository extends JpaRepository<BatchContainer, Long> {

    boolean existsBySscc(String sscc);

    List<BatchContainer> findByBatchIdOrderByIdAsc(Long batchId);

    List<BatchContainer> findByBatchIdIn(Collection<Long> batchIds);

    long countByBatchId(Long batchId);
}
