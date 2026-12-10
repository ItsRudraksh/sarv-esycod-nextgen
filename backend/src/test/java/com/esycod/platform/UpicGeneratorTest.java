package com.esycod.platform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.esycod.platform.masterdata.UpicGenerator;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class UpicGeneratorTest {

    private final UpicGenerator generator = new UpicGenerator(null);

    @Test
    void generates19CharUppercaseAlphanumericUpicWithGs1Prefix() {
        String upic = generator.generateCandidate("AAICS6960Q");
        assertEquals(19, upic.length());
        assertTrue(UpicGenerator.UPIC_PATTERN.matcher(upic).matches());
        assertTrue(upic.startsWith("AAICS6960Q01"));
    }

    @Test
    void fallsBackToDefaultPrefixWhenBlankOrShort() {
        String fromNull = generator.generateCandidate(null);
        assertTrue(UpicGenerator.UPIC_PATTERN.matcher(fromNull).matches());
        assertTrue(fromNull.startsWith(UpicGenerator.DEFAULT_PREFIX + "01"));

        String fromShort = generator.generateCandidate("sarv");
        assertTrue(UpicGenerator.UPIC_PATTERN.matcher(fromShort).matches());
        assertTrue(fromShort.startsWith("SARV00000001"));
    }

    @Test
    void retriesUntilUniqueUpicFound() {
        AtomicInteger calls = new AtomicInteger();
        String unique = generator.generateUnique("AAICS6960Q", candidate -> calls.incrementAndGet() <= 2);
        assertEquals(3, calls.get());
        assertTrue(UpicGenerator.UPIC_PATTERN.matcher(unique).matches());

        Set<String> batch = new HashSet<>();
        for (int i = 0; i < 50; i++) {
            batch.add(generator.generateCandidate("AAICS6960Q"));
        }
        assertEquals(50, batch.size());
    }

    @Test
    void validatesUserSuppliedUpic() {
        assertEquals("AAICS6960Q01QX93N95", UpicGenerator.normalizeAndValidate(" aaics6960q01qx93n95 "));
        assertNotEquals("", UpicGenerator.normalizeAndValidate("AAICS6960Q01QX93N95"));
        assertThrows(IllegalArgumentException.class, () -> UpicGenerator.normalizeAndValidate("SHORT123"));
        assertThrows(IllegalArgumentException.class, () -> UpicGenerator.normalizeAndValidate("AAICS6960Q01QX93N9!"));
    }
}
