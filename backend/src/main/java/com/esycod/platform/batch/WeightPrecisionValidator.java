package com.esycod.platform.batch;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Validates pharmaceutical weighing precision (1..4 decimals), calculates net weight,
 * and evaluates QA gross-weight (GWQ) deviation against configurable tolerance bounds.
 */
@Component
public class WeightPrecisionValidator {

    public static final BigDecimal DEFAULT_TOLERANCE_PERCENT = new BigDecimal("1.0");
    public static final BigDecimal DEFAULT_TOLERANCE_FLOOR = new BigDecimal("0.0500");

    private final BigDecimal tolerancePercent;
    private final BigDecimal toleranceFloor;

    public WeightPrecisionValidator() {
        this(DEFAULT_TOLERANCE_PERCENT, DEFAULT_TOLERANCE_FLOOR);
    }

    @Autowired
    public WeightPrecisionValidator(
            @Value("${esycod.qa.weight-tolerance-percent:1.0}") BigDecimal tolerancePercent,
            @Value("${esycod.qa.weight-tolerance-floor:0.0500}") BigDecimal toleranceFloor
    ) {
        this.tolerancePercent = tolerancePercent != null ? tolerancePercent : DEFAULT_TOLERANCE_PERCENT;
        this.toleranceFloor = toleranceFloor != null ? toleranceFloor : DEFAULT_TOLERANCE_FLOOR;
    }

    public void validateUomPrecision(short uomPrecision) {
        if (uomPrecision < 1 || uomPrecision > 4) {
            throw new IllegalArgumentException(
                    "uomPrecision must be between 1 and 4, got: " + uomPrecision);
        }
    }

    public void validateScale(BigDecimal value, short uomPrecision, String fieldName) {
        validateUomPrecision(uomPrecision);
        if (value == null) {
            return;
        }
        int effectiveScale = Math.max(0, value.stripTrailingZeros().scale());
        if (effectiveScale > uomPrecision) {
            throw new IllegalArgumentException(
                    fieldName + " exceeds allowed UOM precision of " + uomPrecision + " decimal places.");
        }
    }

    public BigDecimal validateAndCalculateNetWeight(
            BigDecimal tareWeight,
            BigDecimal grossWeight,
            short uomPrecision
    ) {
        validateUomPrecision(uomPrecision);
        if (tareWeight == null) {
            throw new IllegalArgumentException("tareWeight is required.");
        }
        if (grossWeight == null) {
            throw new IllegalArgumentException("grossWeight is required.");
        }
        validateScale(tareWeight, uomPrecision, "tareWeight");
        validateScale(grossWeight, uomPrecision, "grossWeight");

        if (tareWeight.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("tareWeight must be >= 0.");
        }
        if (grossWeight.compareTo(tareWeight) < 0) {
            throw new IllegalArgumentException("grossWeight must be >= tareWeight.");
        }
        return grossWeight.subtract(tareWeight).setScale(uomPrecision, RoundingMode.HALF_UP);
    }

    public BigDecimal validateQaGrossWeight(
            BigDecimal tareWeight,
            BigDecimal grossWeightQa,
            short uomPrecision
    ) {
        validateUomPrecision(uomPrecision);
        if (grossWeightQa == null) {
            return null;
        }
        validateScale(grossWeightQa, uomPrecision, "grossWeightQa");
        if (tareWeight != null && grossWeightQa.compareTo(tareWeight) < 0) {
            throw new IllegalArgumentException("grossWeightQa must be >= tareWeight.");
        }
        return grossWeightQa.setScale(uomPrecision, RoundingMode.HALF_UP);
    }

    public GwqDeviation evaluateQaDeviation(
            BigDecimal grossWeight,
            BigDecimal grossWeightQa,
            short uomPrecision
    ) {
        validateUomPrecision(uomPrecision);
        if (grossWeight == null || grossWeightQa == null) {
            return new GwqDeviation(null, null, null);
        }
        BigDecimal deviation = grossWeightQa.subtract(grossWeight)
                .abs()
                .setScale(uomPrecision, RoundingMode.HALF_UP);
        BigDecimal pctLimit = grossWeight.abs()
                .multiply(tolerancePercent)
                .divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);
        BigDecimal maxAllowed = pctLimit.max(toleranceFloor);
        boolean withinTolerance = deviation.compareTo(maxAllowed) <= 0;
        return new GwqDeviation(deviation, maxAllowed, withinTolerance);
    }

    public BigDecimal getTolerancePercent() {
        return tolerancePercent;
    }

    public BigDecimal getToleranceFloor() {
        return toleranceFloor;
    }

    public record GwqDeviation(
            BigDecimal deviation,
            BigDecimal maxAllowedDeviation,
            Boolean withinTolerance
    ) {
    }
}
