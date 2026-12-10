package com.esycod.platform.audit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.esycod.platform.audit.AuditExplorerDtos.AuditDiffEntry;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

class JsonDiffCalculatorTest {

    @Test
    void computesAddedRemovedAndModifiedFieldsAcrossNestedObjectsAndArrays() {
        String beforeJson = """
                {
                  "batchNo": "SB26-001",
                  "status": 2,
                  "remarks": "Pending QA",
                  "weights": {
                    "gross": 27.5,
                    "tare": 2.5
                  },
                  "containers": ["DRUM-01", "DRUM-02"]
                }
                """;
        String afterJson = """
                {
                  "batchNo": "SB26-001",
                  "status": 3,
                  "approvedBy": "qa@sarvbiolabs.com",
                  "weights": {
                    "gross": 27.5,
                    "tare": 2.45,
                    "net": 25.05
                  },
                  "containers": ["DRUM-01", "DRUM-02", "DRUM-03"]
                }
                """;

        List<AuditDiffEntry> diffs = JsonDiffCalculator.computeDiffs(beforeJson, afterJson);
        Map<String, AuditDiffEntry> byPath = diffs.stream()
                .collect(Collectors.toMap(AuditDiffEntry::path, Function.identity()));

        assertEquals(6, diffs.size());
        assertEquals(6, JsonDiffCalculator.countChangedFields(beforeJson, afterJson));

        AuditDiffEntry statusDiff = byPath.get("status");
        assertEquals("MODIFIED", statusDiff.changeType());
        assertEquals("2", statusDiff.beforeValue());
        assertEquals("3", statusDiff.afterValue());

        AuditDiffEntry remarksDiff = byPath.get("remarks");
        assertEquals("REMOVED", remarksDiff.changeType());
        assertEquals("Pending QA", remarksDiff.beforeValue());
        assertNull(remarksDiff.afterValue());

        AuditDiffEntry approvedByDiff = byPath.get("approvedBy");
        assertEquals("ADDED", approvedByDiff.changeType());
        assertNull(approvedByDiff.beforeValue());
        assertEquals("qa@sarvbiolabs.com", approvedByDiff.afterValue());

        AuditDiffEntry tareDiff = byPath.get("weights.tare");
        assertEquals("MODIFIED", tareDiff.changeType());
        assertEquals("2.5", tareDiff.beforeValue());
        assertEquals("2.45", tareDiff.afterValue());

        AuditDiffEntry netDiff = byPath.get("weights.net");
        assertEquals("ADDED", netDiff.changeType());
        assertNull(netDiff.beforeValue());
        assertEquals("25.05", netDiff.afterValue());

        AuditDiffEntry containerAddedDiff = byPath.get("containers[2]");
        assertEquals("ADDED", containerAddedDiff.changeType());
        assertNull(containerAddedDiff.beforeValue());
        assertEquals("DRUM-03", containerAddedDiff.afterValue());

        assertNull(byPath.get("batchNo"));
        assertNull(byPath.get("weights.gross"));
    }

    @Test
    void handlesCreateAndDeleteEventsWithNullSides() {
        String createdJson = """
                {
                  "code": "API-SEN-20",
                  "name": "Calcium Sennosides 20%"
                }
                """;

        List<AuditDiffEntry> createDiffs = JsonDiffCalculator.computeDiffs((String) null, createdJson);
        assertEquals(2, createDiffs.size());
        assertTrue(createDiffs.stream().allMatch(d -> "ADDED".equals(d.changeType()) && d.beforeValue() == null));

        List<AuditDiffEntry> deleteDiffs = JsonDiffCalculator.computeDiffs(createdJson, (String) null);
        assertEquals(2, deleteDiffs.size());
        assertTrue(deleteDiffs.stream().allMatch(d -> "REMOVED".equals(d.changeType()) && d.afterValue() == null));
    }

    @Test
    void returnsZeroDiffsForIdenticalOrNullJson() {
        String state = """
                {"status":"APPROVED","count":4}
                """;
        assertTrue(JsonDiffCalculator.computeDiffs(state, state).isEmpty());
        assertEquals(0, JsonDiffCalculator.countChangedFields(state, state));
        assertTrue(JsonDiffCalculator.computeDiffs((String) null, (String) null).isEmpty());
        assertEquals(0, JsonDiffCalculator.countChangedFields(null, "   "));
    }
}
