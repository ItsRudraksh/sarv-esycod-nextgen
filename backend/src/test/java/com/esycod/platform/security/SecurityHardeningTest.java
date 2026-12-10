package com.esycod.platform.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import com.esycod.platform.common.GlobalExceptionHandler;
import com.esycod.platform.common.TextSanitizer;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

class SecurityHardeningTest {

    private final GlobalExceptionHandler exceptionHandler = new GlobalExceptionHandler();

    @Test
    void handleUnexpectedReturnsGeneric500WithoutLeakingInternalDetails() {
        RuntimeException ex = new RuntimeException("secret sql stack");

        ProblemDetail problem = exceptionHandler.handleUnexpected(ex);

        assertNotNull(problem);
        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR.value(), problem.getStatus());
        assertEquals("Internal Server Error", problem.getTitle());
        assertEquals("An unexpected internal error occurred.", problem.getDetail());
        assertFalse(problem.getDetail().contains("secret sql stack"));
        assertFalse(problem.getDetail().contains("Exception"));
        assertFalse(problem.getDetail().contains("RuntimeException"));
        assertFalse(problem.getDetail().contains("at com.esycod"));
    }

    @Test
    void handleDataIntegrityReturns409WithoutLeakingConstraintSql() {
        DataIntegrityViolationException ex = new DataIntegrityViolationException(
                "could not execute statement; SQL [insert into products ...]; constraint [uk_products_upic]",
                new RuntimeException("ERROR: duplicate key value violates unique constraint \"uk_products_upic\"")
        );

        ProblemDetail problem = exceptionHandler.handleDataIntegrity(ex);

        assertNotNull(problem);
        assertEquals(HttpStatus.CONFLICT.value(), problem.getStatus());
        assertEquals("Data Conflict", problem.getTitle());
        assertEquals("The operation conflicts with an existing record or database constraint.", problem.getDetail());
        assertFalse(problem.getDetail().contains("uk_products_upic"));
        assertFalse(problem.getDetail().contains("duplicate key"));
        assertFalse(problem.getDetail().contains("insert into products"));
        assertFalse(problem.getDetail().contains("SQL"));
    }

    @Test
    void sanitizePlainTextStripsScriptImgAndSpanTagsCleanly() {
        String scriptResult = TextSanitizer.sanitizePlainText("API <script>alert(1)</script> Batch");
        assertEquals("API Batch", scriptResult);
        assertFalse(scriptResult.toLowerCase().contains("script"));
        assertFalse(scriptResult.contains("alert(1)"));

        String imgResult = TextSanitizer.sanitizePlainText("Label <img src=x onerror=alert(1)> Clean");
        assertEquals("Label Clean", imgResult);
        assertFalse(imgResult.toLowerCase().contains("img"));
        assertFalse(imgResult.toLowerCase().contains("onerror"));

        String spanResult = TextSanitizer.sanitizePlainText("Product <span style=\"color:red\">#25</span>");
        assertEquals("Product #25", spanResult);
        assertFalse(spanResult.toLowerCase().contains("span"));
        assertFalse(spanResult.toLowerCase().contains("color:red"));

        assertEquals(
                "Paracetamol IP (Store < 25°C, NMT 60% RH)",
                TextSanitizer.sanitizePlainText("  Paracetamol IP (Store < 25°C, NMT 60% RH)  ")
        );
        assertNull(TextSanitizer.sanitizePlainText(null));
    }
}
