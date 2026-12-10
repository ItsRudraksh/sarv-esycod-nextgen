package com.esycod.platform.batch;

/**
 * 5-state pharmaceutical batch lifecycle constants matching V1__init_esycod_schema.sql.
 */
public final class BatchStatus {

    public static final short FOR_PRODUCTION = 1;
    public static final short FOR_QA = 2;
    public static final short APPROVED = 3;
    public static final short VERIFIED = 4;
    public static final short SCRAPPED = 5;

    private BatchStatus() {
    }

    public static boolean isValid(short status) {
        return status >= FOR_PRODUCTION && status <= SCRAPPED;
    }

    public static boolean isTerminal(short status) {
        return status == VERIFIED || status == SCRAPPED;
    }

    public static String label(short status) {
        return switch (status) {
            case FOR_PRODUCTION -> "FOR_PRODUCTION";
            case FOR_QA -> "FOR_QA";
            case APPROVED -> "APPROVED";
            case VERIFIED -> "VERIFIED";
            case SCRAPPED -> "SCRAPPED";
            default -> "UNKNOWN(" + status + ")";
        };
    }
}
