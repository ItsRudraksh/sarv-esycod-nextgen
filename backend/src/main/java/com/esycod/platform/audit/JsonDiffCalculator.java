package com.esycod.platform.audit;

import com.esycod.platform.audit.AuditExplorerDtos.AuditDiffEntry;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeSet;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Pure Jackson 3 JSONB diff utility for computing flattened field-level
 * ADDED / REMOVED / MODIFIED audit trail entries from before_state and after_state JSON.
 */
public final class JsonDiffCalculator {

    public static final String CHANGE_ADDED = "ADDED";
    public static final String CHANGE_REMOVED = "REMOVED";
    public static final String CHANGE_MODIFIED = "MODIFIED";

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    private JsonDiffCalculator() {
    }

    /**
     * Parses raw JSONB strings and returns flattened leaf-level diff entries in deterministic path order.
     */
    public static List<AuditDiffEntry> computeDiffs(String beforeJson, String afterJson) {
        JsonNode beforeNode = parseTreeOrNull(beforeJson);
        JsonNode afterNode = parseTreeOrNull(afterJson);
        return computeDiffs(beforeNode, afterNode);
    }

    /**
     * Computes flattened leaf-level diff entries between two parsed Jackson 3 JsonNodes.
     */
    public static List<AuditDiffEntry> computeDiffs(JsonNode beforeNode, JsonNode afterNode) {
        List<AuditDiffEntry> diffs = new ArrayList<>();
        boolean beforeMissing = isAbsent(beforeNode);
        boolean afterMissing = isAbsent(afterNode);

        if (beforeMissing && afterMissing) {
            return List.of();
        }
        if (beforeMissing) {
            flattenSingle("", afterNode, CHANGE_ADDED, diffs);
            return List.copyOf(diffs);
        }
        if (afterMissing) {
            flattenSingle("", beforeNode, CHANGE_REMOVED, diffs);
            return List.copyOf(diffs);
        }

        diffNodes("", beforeNode, afterNode, diffs);
        return List.copyOf(diffs);
    }

    /**
     * Fast helper to count changed leaf fields between before_state and after_state JSONB strings.
     */
    public static int countChangedFields(String beforeJson, String afterJson) {
        boolean beforeBlank = beforeJson == null || beforeJson.isBlank();
        boolean afterBlank = afterJson == null || afterJson.isBlank();
        if (beforeBlank && afterBlank) {
            return 0;
        }
        if (!beforeBlank && !afterBlank && Objects.equals(beforeJson.trim(), afterJson.trim())) {
            return 0;
        }
        return computeDiffs(beforeJson, afterJson).size();
    }

    /**
     * Parses a JSONB string into a generic Java object (Map/List/scalar) for API serialization,
     * returning null if blank or unparseable.
     */
    public static Object parseJsonObjectOrNull(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return MAPPER.readValue(json, Object.class);
        } catch (RuntimeException ex) {
            return json;
        }
    }

    private static JsonNode parseTreeOrNull(String json) {
        if (json == null || json.isBlank()) {
            return null;
        }
        try {
            return MAPPER.readTree(json);
        } catch (RuntimeException ex) {
            return null;
        }
    }

    private static boolean isAbsent(JsonNode node) {
        return node == null || node.isMissingNode() || node.isNull();
    }

    private static void diffNodes(String path, JsonNode before, JsonNode after, List<AuditDiffEntry> diffs) {
        if (before.equals(after)) {
            return;
        }

        if (before.isObject() && after.isObject()) {
            Set<String> allKeys = new TreeSet<>();
            for (Map.Entry<String, JsonNode> entry : before.properties()) {
                allKeys.add(entry.getKey());
            }
            for (Map.Entry<String, JsonNode> entry : after.properties()) {
                allKeys.add(entry.getKey());
            }

            for (String key : allKeys) {
                String childPath = path.isEmpty() ? key : path + "." + key;
                boolean inBefore = before.has(key);
                boolean inAfter = after.has(key);
                JsonNode bVal = before.get(key);
                JsonNode aVal = after.get(key);

                if (!inBefore && inAfter) {
                    flattenSingle(childPath, aVal, CHANGE_ADDED, diffs);
                } else if (inBefore && !inAfter) {
                    flattenSingle(childPath, bVal, CHANGE_REMOVED, diffs);
                } else if (bVal != null && aVal != null) {
                    diffNodes(childPath, bVal, aVal, diffs);
                }
            }
            return;
        }

        if (before.isArray() && after.isArray()) {
            int maxLen = Math.max(before.size(), after.size());
            for (int i = 0; i < maxLen; i++) {
                String elemPath = path + "[" + i + "]";
                if (i >= before.size()) {
                    flattenSingle(elemPath, after.get(i), CHANGE_ADDED, diffs);
                } else if (i >= after.size()) {
                    flattenSingle(elemPath, before.get(i), CHANGE_REMOVED, diffs);
                } else {
                    diffNodes(elemPath, before.get(i), after.get(i), diffs);
                }
            }
            return;
        }

        String displayPath = path.isEmpty() ? "$" : path;
        diffs.add(new AuditDiffEntry(
                displayPath,
                CHANGE_MODIFIED,
                formatValue(before),
                formatValue(after)
        ));
    }

    private static void flattenSingle(String path, JsonNode node, String changeType, List<AuditDiffEntry> diffs) {
        if (node == null || node.isMissingNode()) {
            return;
        }

        if (node.isObject()) {
            Set<String> sortedKeys = new TreeSet<>();
            for (Map.Entry<String, JsonNode> entry : node.properties()) {
                sortedKeys.add(entry.getKey());
            }
            if (sortedKeys.isEmpty()) {
                String displayPath = path.isEmpty() ? "$" : path;
                emitSingle(displayPath, "{}", changeType, diffs);
                return;
            }
            for (String key : sortedKeys) {
                String childPath = path.isEmpty() ? key : path + "." + key;
                flattenSingle(childPath, node.get(key), changeType, diffs);
            }
            return;
        }

        if (node.isArray()) {
            if (node.isEmpty()) {
                String displayPath = path.isEmpty() ? "$" : path;
                emitSingle(displayPath, "[]", changeType, diffs);
                return;
            }
            for (int i = 0; i < node.size(); i++) {
                flattenSingle(path + "[" + i + "]", node.get(i), changeType, diffs);
            }
            return;
        }

        String displayPath = path.isEmpty() ? "$" : path;
        emitSingle(displayPath, formatValue(node), changeType, diffs);
    }

    private static void emitSingle(String path, String formattedValue, String changeType, List<AuditDiffEntry> diffs) {
        if (CHANGE_ADDED.equals(changeType)) {
            diffs.add(new AuditDiffEntry(path, CHANGE_ADDED, null, formattedValue));
        } else {
            diffs.add(new AuditDiffEntry(path, CHANGE_REMOVED, formattedValue, null));
        }
    }

    private static String formatValue(JsonNode node) {
        if (node == null || node.isMissingNode()) {
            return null;
        }
        if (node.isNull()) {
            return "null";
        }
        if (node.isString()) {
            return node.stringValue();
        }
        return node.toString();
    }
}
