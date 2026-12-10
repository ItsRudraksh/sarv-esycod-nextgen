package com.esycod.platform.audit;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class CsvSanitizerTest {

    @Test
    void neutralizesAllSpreadsheetFormulaInjectionPrefixes() {
        assertEquals("'=CMD|' /C calc'!A0", AuditQueryRepository.sanitizeCsvCell("=CMD|' /C calc'!A0"));
        assertEquals("'+1+2", AuditQueryRepository.sanitizeCsvCell("+1+2"));
        assertEquals("'-2+3", AuditQueryRepository.sanitizeCsvCell("-2+3"));
        assertEquals("'@SUM(A1:A10)", AuditQueryRepository.sanitizeCsvCell("@SUM(A1:A10)"));
        assertEquals("'\tHYPERLINK(\"http://evil\")", AuditQueryRepository.sanitizeCsvCell("\tHYPERLINK(\"http://evil\")"));
        assertEquals("'\r=1+1", AuditQueryRepository.sanitizeCsvCell("\r=1+1"));
    }

    @Test
    void leavesSafeValuesAndNullsIntact() {
        assertEquals("", AuditQueryRepository.sanitizeCsvCell(null));
        assertEquals("", AuditQueryRepository.sanitizeCsvCell(""));
        assertEquals("SB26-DEV-AP3", AuditQueryRepository.sanitizeCsvCell("SB26-DEV-AP3"));
        assertEquals("qa@sarvbiolabs.com", AuditQueryRepository.sanitizeCsvCell("qa@sarvbiolabs.com"));
        assertEquals("Calcium Sennosides 20%", AuditQueryRepository.sanitizeCsvCell("Calcium Sennosides 20%"));
    }

    @Test
    void appliesRfc4180EscapingAfterFormulaNeutralization() {
        assertEquals("\"'=SUM(A1,B1)\"", AuditQueryRepository.escapeCsvCell("=SUM(A1,B1)"));
        assertEquals("\"Plot No. 2, Kala Amb\"", AuditQueryRepository.escapeCsvCell("Plot No. 2, Kala Amb"));
        assertEquals("\"Said \"\"Approved\"\"\"", AuditQueryRepository.escapeCsvCell("Said \"Approved\""));
        assertEquals("\"Line 1\nLine 2\"", AuditQueryRepository.escapeCsvCell("Line 1\nLine 2"));
        assertEquals("SB26-001", AuditQueryRepository.escapeCsvCell("SB26-001"));
    }
}
