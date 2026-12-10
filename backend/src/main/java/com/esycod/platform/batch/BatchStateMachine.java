package com.esycod.platform.batch;

import org.springframework.stereotype.Component;

/**
 * Enforces the 5-state pharmaceutical batch lifecycle:
 * 1 (FOR_PRODUCTION) -> 2 (FOR_QA) | 5 (SCRAPPED)
 * 2 (FOR_QA)         -> 3 (APPROVED) | 5 (SCRAPPED)
 * 3 (APPROVED)       -> 4 (VERIFIED) | 5 (SCRAPPED)
 * 4 (VERIFIED)       -> terminal
 * 5 (SCRAPPED)       -> terminal
 */
@Component
public class BatchStateMachine {

    public boolean canTransition(short fromStatus, short toStatus) {
        return switch (fromStatus) {
            case BatchStatus.FOR_PRODUCTION ->
                    toStatus == BatchStatus.FOR_QA || toStatus == BatchStatus.SCRAPPED;
            case BatchStatus.FOR_QA ->
                    toStatus == BatchStatus.APPROVED || toStatus == BatchStatus.SCRAPPED;
            case BatchStatus.APPROVED ->
                    toStatus == BatchStatus.VERIFIED || toStatus == BatchStatus.SCRAPPED;
            case BatchStatus.VERIFIED, BatchStatus.SCRAPPED -> false;
            default -> false;
        };
    }

    public void assertCanTransition(short fromStatus, short toStatus) {
        if (BatchStatus.isTerminal(fromStatus)) {
            throw new BatchConflictException(
                    "Batch is in terminal state " + BatchStatus.label(fromStatus)
                            + " and cannot transition to " + BatchStatus.label(toStatus) + ".");
        }
        if (!canTransition(fromStatus, toStatus)) {
            throw new BatchConflictException(
                    "Invalid batch status transition from " + BatchStatus.label(fromStatus)
                            + " to " + BatchStatus.label(toStatus) + ".");
        }
    }

    public void assertCanTransition(Batch batch, short toStatus) {
        assertCanTransition(batch.getStatus(), toStatus);
    }

    public void assertWeightsMutable(Batch batch) {
        if (batch.getStatus() >= BatchStatus.APPROVED) {
            throw new BatchConflictException(
                    "Batch weights and details cannot be modified once batch is in state "
                            + BatchStatus.label(batch.getStatus()) + ".");
        }
    }

    public void assertInQaReview(Batch batch) {
        if (batch.getStatus() != BatchStatus.FOR_QA) {
            throw new BatchConflictException(
                    "QA review operations require batch status FOR_QA, but current status is "
                            + BatchStatus.label(batch.getStatus()) + ".");
        }
    }
}
