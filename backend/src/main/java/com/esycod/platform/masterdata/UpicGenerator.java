package com.esycod.platform.masterdata;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Generates unique 19-character uppercase alphanumeric UPIC identifiers:
 * {10-char GS1 company prefix} + "01" + {7-char cryptographic random alphanumeric}.
 * Matches V1 database constraint: upic ~ '^[A-Z0-9]{19}$'.
 */
@Component
public class UpicGenerator {

    public static final Pattern UPIC_PATTERN = Pattern.compile("^[A-Z0-9]{19}$");
    public static final String DEFAULT_PREFIX = "AAICS6960Q";
    private static final String ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final int MAX_ATTEMPTS = 25;

    private final ProductRepository productRepository;
    private final SecureRandom secureRandom = new SecureRandom();

    public UpicGenerator(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    public String generateUnique(String gs1CompanyPrefix) {
        return generateUnique(gs1CompanyPrefix, productRepository::existsByUpic);
    }

    public String generateUnique(String gs1CompanyPrefix, Predicate<String> existsCheck) {
        for (int attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            String candidate = generateCandidate(gs1CompanyPrefix);
            if (!existsCheck.test(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to generate a unique UPIC after " + MAX_ATTEMPTS + " attempts.");
    }

    public String generateCandidate(String gs1CompanyPrefix) {
        String normalizedPrefix = normalizePrefix(gs1CompanyPrefix);
        StringBuilder sb = new StringBuilder(19);
        sb.append(normalizedPrefix).append("01");
        for (int i = 0; i < 7; i++) {
            sb.append(ALPHABET.charAt(secureRandom.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }

    public static String normalizeAndValidate(String rawUpic) {
        String normalized = rawUpic.trim().toUpperCase(Locale.ROOT);
        if (!UPIC_PATTERN.matcher(normalized).matches()) {
            throw new IllegalArgumentException("UPIC must be exactly 19 uppercase alphanumeric characters (A-Z, 0-9).");
        }
        return normalized;
    }

    private static String normalizePrefix(String gs1CompanyPrefix) {
        String base = (gs1CompanyPrefix == null || gs1CompanyPrefix.isBlank())
                ? DEFAULT_PREFIX
                : gs1CompanyPrefix.replaceAll("[^A-Za-z0-9]", "").toUpperCase(Locale.ROOT);
        if (base.isEmpty()) {
            base = DEFAULT_PREFIX;
        }
        if (base.length() > 10) {
            return base.substring(0, 10);
        }
        if (base.length() < 10) {
            return base + "0".repeat(10 - base.length());
        }
        return base;
    }
}
