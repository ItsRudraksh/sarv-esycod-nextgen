package com.esycod.platform.common;

import java.util.regex.Pattern;

/**
 * Plain-text sanitizer for pharmaceutical master-data and compliance fields.
 * Permanently prevents stored XSS (such as legacy Product #25/#27 HTML markup).
 */
public final class TextSanitizer {

    public static final String HTML_REJECTED_MESSAGE =
            "HTML markup is not permitted in plain-text pharmaceutical fields";

    private static final Pattern SCRIPT_OR_STYLE_BLOCK_PATTERN =
            Pattern.compile("(?is)<\\s*(script|style)\\b[^>]*>.*?<\\s*/\\s*\\1\\s*>");

    private static final Pattern HTML_TAG_PATTERN =
            Pattern.compile("<\\s*/?\\s*[a-zA-Z!][a-zA-Z0-9:-]*(\\s[^>]*)?>", Pattern.CASE_INSENSITIVE);

    private static final Pattern DANGEROUS_PATTERN =
            Pattern.compile(
                    "(?i)(<\\s*script|<\\s*iframe|<\\s*object|<\\s*embed|<\\s*svg|<\\s*img|<\\s*span|<\\s*div|<\\s*style|<\\s*link|<\\s*a\\b|javascript\\s*:|vbscript\\s*:|data\\s*:\\s*text/html|on[a-z]+\\s*=)",
                    Pattern.CASE_INSENSITIVE
            );

    private static final Pattern DANGEROUS_SCHEME_PATTERN =
            Pattern.compile("(?i)(javascript|vbscript)\\s*:|data\\s*:\\s*text/html");

    private static final Pattern MULTI_WHITESPACE_PATTERN =
            Pattern.compile("\\s+");

    private TextSanitizer() {
    }

    /**
     * Strips script/style blocks, HTML tags, and dangerous URI schemes to produce clean plain text.
     * Null values are returned as null.
     */
    public static String sanitizePlainText(String value) {
        if (value == null) {
            return null;
        }
        String withoutBlocks = SCRIPT_OR_STYLE_BLOCK_PATTERN.matcher(value).replaceAll(" ");
        String withoutTags = HTML_TAG_PATTERN.matcher(withoutBlocks).replaceAll(" ");
        String withoutSchemes = DANGEROUS_SCHEME_PATTERN.matcher(withoutTags).replaceAll("");
        return MULTI_WHITESPACE_PATTERN.matcher(withoutSchemes).replaceAll(" ").trim();
    }

    /**
     * Validates that a plain-text value contains no HTML tags or script schemes and returns the trimmed value.
     * Null values are returned as null.
     */
    public static String requirePlainText(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        if (containsHtmlOrScript(trimmed)) {
            throw new IllegalArgumentException(HTML_REJECTED_MESSAGE);
        }
        return trimmed;
    }

    /**
     * Validates that a required plain-text value is non-blank and contains no HTML tags or script schemes.
     */
    public static String requireNonBlankPlainText(String value, String fieldName) {
        String sanitized = requirePlainText(value);
        if (sanitized == null || sanitized.isEmpty()) {
            throw new IllegalArgumentException(fieldName + " is required");
        }
        return sanitized;
    }

    public static boolean containsHtmlOrScript(String value) {
        if (value == null || value.isEmpty()) {
            return false;
        }
        return HTML_TAG_PATTERN.matcher(value).find() || DANGEROUS_PATTERN.matcher(value).find();
    }
}
