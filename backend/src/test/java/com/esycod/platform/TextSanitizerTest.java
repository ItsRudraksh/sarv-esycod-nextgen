package com.esycod.platform;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.esycod.platform.common.TextSanitizer;
import org.junit.jupiter.api.Test;

class TextSanitizerTest {

    @Test
    void allowsPlainPharmaceuticalText() {
        assertEquals(
                "Paracetamol IP (Store < 25°C, NMT 60% RH)",
                TextSanitizer.requirePlainText("  Paracetamol IP (Store < 25°C, NMT 60% RH)  ")
        );
        assertNull(TextSanitizer.requirePlainText(null));
    }

    @Test
    void rejectsScriptTag() {
        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> TextSanitizer.requirePlainText("API<script>alert(1)</script>")
        );
        assertEquals(TextSanitizer.HTML_REJECTED_MESSAGE, ex.getMessage());
    }

    @Test
    void rejectsLegacySpanMarkup() {
        IllegalArgumentException ex = assertThrows(
                IllegalArgumentException.class,
                () -> TextSanitizer.requirePlainText("Product <span style=\"color:red\">#25</span>")
        );
        assertEquals(TextSanitizer.HTML_REJECTED_MESSAGE, ex.getMessage());
    }

    @Test
    void rejectsJavascriptSchemeAndEventHandlers() {
        IllegalArgumentException ex1 = assertThrows(
                IllegalArgumentException.class,
                () -> TextSanitizer.requirePlainText("javascript:alert('xss')")
        );
        assertEquals(TextSanitizer.HTML_REJECTED_MESSAGE, ex1.getMessage());

        IllegalArgumentException ex2 = assertThrows(
                IllegalArgumentException.class,
                () -> TextSanitizer.requirePlainText("<img src=x onerror=alert(1)>")
        );
        assertEquals(TextSanitizer.HTML_REJECTED_MESSAGE, ex2.getMessage());
    }
}
