package com.esycod.platform.batch;

/**
 * Container type constants matching V1__init_esycod_schema.sql (container_type BETWEEN 1 AND 6).
 */
public final class ContainerType {

    public static final short STAINLESS_STEEL = 1;
    public static final short HDPE = 2;
    public static final short LDPE = 3;
    public static final short SAMPLE_POUCH = 4;
    public static final short CORRUGATED_BOX = 5;
    public static final short ALUMINIUM_CANISTER = 6;

    private ContainerType() {
    }

    public static boolean isValid(short type) {
        return type >= STAINLESS_STEEL && type <= ALUMINIUM_CANISTER;
    }

    public static short requireValid(Short type) {
        if (type == null || !isValid(type)) {
            throw new IllegalArgumentException(
                    "Invalid containerType: " + type + ". Allowed values are 1..6.");
        }
        return type;
    }

    public static String label(short type) {
        return switch (type) {
            case STAINLESS_STEEL -> "Stainless Steel";
            case HDPE -> "HDPE";
            case LDPE -> "LDPE";
            case SAMPLE_POUCH -> "Sample Pouch";
            case CORRUGATED_BOX -> "Corrugated Box";
            case ALUMINIUM_CANISTER -> "Aluminium Canister";
            default -> "Unknown(" + type + ")";
        };
    }
}
