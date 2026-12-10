package com.esycod.platform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.esycod.platform.batch.WeightPrecisionValidator;
import com.esycod.platform.batch.WeightPrecisionValidator.GwqDeviation;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class WeightPrecisionValidatorTest {

    private final WeightPrecisionValidator validator = new WeightPrecisionValidator();

    @Test
    void validatesUomPrecisionBounds() {
        assertThrows(IllegalArgumentException.class, () -> validator.validateUomPrecision((short) 0));
        assertThrows(IllegalArgumentException.class, () -> validator.validateUomPrecision((short) 5));
        validator.validateUomPrecision((short) 1);
        validator.validateUomPrecision((short) 4);
    }

    @Test
    void calculatesNetWeightAndEnforcesScale() {
        BigDecimal net = validator.validateAndCalculateNetWeight(
                new BigDecimal("2.500"),
                new BigDecimal("27.500"),
                (short) 3
        );
        assertEquals(new BigDecimal("25.000"), net);

        // Exceeds precision 2
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndCalculateNetWeight(
                new BigDecimal("1.123"),
                new BigDecimal("10.00"),
                (short) 2
        ));

        // Negative tare weight
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndCalculateNetWeight(
                new BigDecimal("-0.10"),
                new BigDecimal("10.00"),
                (short) 2
        ));

        // Gross weight less than tare weight
        assertThrows(IllegalArgumentException.class, () -> validator.validateAndCalculateNetWeight(
                new BigDecimal("5.00"),
                new BigDecimal("4.99"),
                (short) 2
        ));
    }

    @Test
    void validatesQaGrossWeightAndEvaluatesTolerance() {
        BigDecimal qa = validator.validateQaGrossWeight(
                new BigDecimal("2.500"),
                new BigDecimal("27.600"),
                (short) 3
        );
        assertEquals(new BigDecimal("27.600"), qa);

        assertThrows(IllegalArgumentException.class, () -> validator.validateQaGrossWeight(
                new BigDecimal("2.500"),
                new BigDecimal("2.400"),
                (short) 3
        ));

        // 1% of 27.500 = 0.2750; deviation 0.100 <= 0.2750 -> within tolerance
        GwqDeviation within = validator.evaluateQaDeviation(
                new BigDecimal("27.500"),
                new BigDecimal("27.600"),
                (short) 3
        );
        assertEquals(new BigDecimal("0.100"), within.deviation());
        assertTrue(Boolean.TRUE.equals(within.withinTolerance()));

        // Deviation 0.500 > 0.2750 -> out of tolerance
        GwqDeviation outside = validator.evaluateQaDeviation(
                new BigDecimal("27.500"),
                new BigDecimal("28.000"),
                (short) 3
        );
        assertEquals(new BigDecimal("0.500"), outside.deviation());
        assertFalse(Boolean.TRUE.equals(outside.withinTolerance()));

        // Small gross weight uses 0.0500 floor (1% of 1.000 = 0.0100 < 0.0500)
        GwqDeviation floorCase = validator.evaluateQaDeviation(
                new BigDecimal("1.000"),
                new BigDecimal("1.045"),
                (short) 3
        );
        assertEquals(new BigDecimal("0.045"), floorCase.deviation());
        assertTrue(Boolean.TRUE.equals(floorCase.withinTolerance()));

        // Null GWQ returns null deviation and null withinTolerance
        GwqDeviation missing = validator.evaluateQaDeviation(
                new BigDecimal("27.500"),
                null,
                (short) 3
        );
        assertNull(missing.deviation());
        assertNull(missing.withinTolerance());
    }
}
