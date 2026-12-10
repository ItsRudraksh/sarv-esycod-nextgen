package com.esycod.platform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.esycod.platform.batch.SsccGenerator;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class SsccGeneratorTest {

    private final SsccGenerator generator = new SsccGenerator(null);

    @Test
    void generates19CharUppercaseAlphanumericSsccWithGs1Prefix() {
        String sscc = generator.generateCandidate("AAICS6960Q");
        assertEquals(19, sscc.length());
        assertTrue(SsccGenerator.SSCC_PATTERN.matcher(sscc).matches());
        assertTrue(sscc.startsWith("AAICS6960Q01"));
    }

    @Test
    void fallsBackToDefaultPrefixAndNormalizesShortOrLongPrefixes() {
        String fromNull = generator.generateCandidate(null);
        assertTrue(SsccGenerator.SSCC_PATTERN.matcher(fromNull).matches());
        assertTrue(fromNull.startsWith(SsccGenerator.DEFAULT_PREFIX + "01"));

        String fromShort = generator.generateCandidate("sarv");
        assertTrue(SsccGenerator.SSCC_PATTERN.matcher(fromShort).matches());
        assertTrue(fromShort.startsWith("SARV00000001"));

        String fromLong = generator.generateCandidate("ABCDEFGHIJKLMNO");
        assertTrue(SsccGenerator.SSCC_PATTERN.matcher(fromLong).matches());
        assertTrue(fromLong.startsWith("ABCDEFGHIJ01"));
    }

    @Test
    void retriesUntilUniqueSsccFound() {
        AtomicInteger calls = new AtomicInteger();
        String unique = generator.generateUnique("AAICS6960Q", candidate -> calls.incrementAndGet() <= 2);
        assertEquals(3, calls.get());
        assertTrue(SsccGenerator.SSCC_PATTERN.matcher(unique).matches());

        Set<String> generated = new HashSet<>();
        for (int i = 0; i < 50; i++) {
            generated.add(generator.generateCandidate("AAICS6960Q"));
        }
        assertEquals(50, generated.size());
    }

    @Test
    void validatesUserSuppliedSscc() {
        assertEquals("AAICS6960Q018KYG0YK", SsccGenerator.normalizeAndValidate(" aaics6960q018kyg0yk "));
        assertNotEquals("", SsccGenerator.normalizeAndValidate("AAICS6960Q018KYG0YK"));
        assertThrows(IllegalArgumentException.class, () -> SsccGenerator.normalizeAndValidate("SHORT123"));
        assertThrows(IllegalArgumentException.class, () -> SsccGenerator.normalizeAndValidate("AAICS6960Q018KYG0Y!"));
    }
}
