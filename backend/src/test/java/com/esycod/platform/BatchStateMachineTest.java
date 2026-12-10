package com.esycod.platform;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchConflictException;
import com.esycod.platform.batch.BatchStateMachine;
import com.esycod.platform.batch.BatchStatus;
import org.junit.jupiter.api.Test;

class BatchStateMachineTest {

    private final BatchStateMachine stateMachine = new BatchStateMachine();

    @Test
    void allowsValidForwardAndScrapTransitions() {
        assertTrue(stateMachine.canTransition(BatchStatus.FOR_PRODUCTION, BatchStatus.FOR_QA));
        assertTrue(stateMachine.canTransition(BatchStatus.FOR_PRODUCTION, BatchStatus.SCRAPPED));
        assertTrue(stateMachine.canTransition(BatchStatus.FOR_QA, BatchStatus.APPROVED));
        assertTrue(stateMachine.canTransition(BatchStatus.FOR_QA, BatchStatus.SCRAPPED));
        assertTrue(stateMachine.canTransition(BatchStatus.APPROVED, BatchStatus.VERIFIED));
        assertTrue(stateMachine.canTransition(BatchStatus.APPROVED, BatchStatus.SCRAPPED));

        assertDoesNotThrow(() -> stateMachine.assertCanTransition(BatchStatus.FOR_PRODUCTION, BatchStatus.FOR_QA));
        assertDoesNotThrow(() -> stateMachine.assertCanTransition(BatchStatus.FOR_QA, BatchStatus.APPROVED));
        assertDoesNotThrow(() -> stateMachine.assertCanTransition(BatchStatus.APPROVED, BatchStatus.VERIFIED));
    }

    @Test
    void rejectsRegressionsAndSkippedStates() {
        assertFalse(stateMachine.canTransition(BatchStatus.FOR_PRODUCTION, BatchStatus.APPROVED));
        assertFalse(stateMachine.canTransition(BatchStatus.FOR_PRODUCTION, BatchStatus.VERIFIED));
        assertFalse(stateMachine.canTransition(BatchStatus.FOR_QA, BatchStatus.FOR_PRODUCTION));
        assertFalse(stateMachine.canTransition(BatchStatus.FOR_QA, BatchStatus.VERIFIED));
        assertFalse(stateMachine.canTransition(BatchStatus.APPROVED, BatchStatus.FOR_QA));
        assertFalse(stateMachine.canTransition(BatchStatus.APPROVED, BatchStatus.FOR_PRODUCTION));

        assertThrows(BatchConflictException.class,
                () -> stateMachine.assertCanTransition(BatchStatus.FOR_PRODUCTION, BatchStatus.APPROVED));
        assertThrows(BatchConflictException.class,
                () -> stateMachine.assertCanTransition(BatchStatus.FOR_QA, BatchStatus.FOR_PRODUCTION));
        assertThrows(BatchConflictException.class,
                () -> stateMachine.assertCanTransition(BatchStatus.APPROVED, BatchStatus.FOR_QA));
    }

    @Test
    void rejectsAnyTransitionFromTerminalStates() {
        for (short target : new short[]{
                BatchStatus.FOR_PRODUCTION,
                BatchStatus.FOR_QA,
                BatchStatus.APPROVED,
                BatchStatus.VERIFIED,
                BatchStatus.SCRAPPED
        }) {
            assertFalse(stateMachine.canTransition(BatchStatus.VERIFIED, target));
            assertFalse(stateMachine.canTransition(BatchStatus.SCRAPPED, target));
            assertThrows(BatchConflictException.class,
                    () -> stateMachine.assertCanTransition(BatchStatus.VERIFIED, target));
            assertThrows(BatchConflictException.class,
                    () -> stateMachine.assertCanTransition(BatchStatus.SCRAPPED, target));
        }
    }

    @Test
    void enforcesWeightMutabilityAndQaReviewGuards() {
        Batch batch = new Batch();

        batch.setStatus(BatchStatus.FOR_PRODUCTION);
        assertDoesNotThrow(() -> stateMachine.assertWeightsMutable(batch));
        assertThrows(BatchConflictException.class, () -> stateMachine.assertInQaReview(batch));

        batch.setStatus(BatchStatus.FOR_QA);
        assertDoesNotThrow(() -> stateMachine.assertWeightsMutable(batch));
        assertDoesNotThrow(() -> stateMachine.assertInQaReview(batch));

        batch.setStatus(BatchStatus.APPROVED);
        assertThrows(BatchConflictException.class, () -> stateMachine.assertWeightsMutable(batch));
        assertThrows(BatchConflictException.class, () -> stateMachine.assertInQaReview(batch));

        batch.setStatus(BatchStatus.SCRAPPED);
        assertThrows(BatchConflictException.class, () -> stateMachine.assertWeightsMutable(batch));
    }
}
