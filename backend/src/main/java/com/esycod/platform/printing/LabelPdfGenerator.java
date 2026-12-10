package com.esycod.platform.printing;

import com.esycod.platform.batch.Batch;
import com.esycod.platform.batch.BatchContainer;
import com.esycod.platform.masterdata.Product;
import com.esycod.platform.org.Manufacturer;
import com.esycod.platform.qr.Ed25519QrSigner;
import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.BaseFont;
import com.lowagie.text.pdf.ColumnText;
import com.lowagie.text.pdf.PdfContentByte;
import com.lowagie.text.pdf.PdfGState;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfPageEventHelper;
import com.lowagie.text.pdf.PdfWriter;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * Renders watermarked Sarv Biolabs regulatory Label PDFs (Format No: F/QA/058/02-02)
 * and Packing Slip PDFs using OpenPDF + ZXing QR codes.
 */
@Component
public class LabelPdfGenerator {

    private static final Color SARV_NAVY = new Color(15, 23, 42);
    private static final Color SARV_CYAN_DARK = new Color(0, 119, 168);
    private static final Color SARV_SLATE = new Color(71, 85, 105);
    private static final Color SARV_BORDER = new Color(203, 213, 225);
    private static final Color SARV_BG_SOFT = new Color(248, 250, 252);

    private final Ed25519QrSigner qrSigner;

    public LabelPdfGenerator(Ed25519QrSigner qrSigner) {
        this.qrSigner = qrSigner;
    }

    public byte[] generateLabelPdf(Batch batch, List<BatchContainer> containers, String watermarkText) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A5.rotate(), 24, 24, 24, 24);
        try {
            PdfWriter writer = PdfWriter.getInstance(doc, out);
            writer.setPageEvent(new DiagonalWatermarkEvent(watermarkText));
            doc.open();

            Product product = batch.getProduct();
            Manufacturer mfg = product.getManufacturer();
            String formatNo = (mfg.getLabelFormatNo() != null && !mfg.getLabelFormatNo().isBlank())
                    ? mfg.getLabelFormatNo()
                    : "Format No: F/QA/058/02-02";
            short precision = batch.getUomPrecision();

            Font titleFont = new Font(Font.HELVETICA, 12, Font.BOLD, SARV_NAVY);
            Font formatFont = new Font(Font.COURIER, 8, Font.BOLD, SARV_CYAN_DARK);
            Font labelFont = new Font(Font.HELVETICA, 8, Font.BOLD, SARV_SLATE);
            Font valueFont = new Font(Font.HELVETICA, 9, Font.NORMAL, SARV_NAVY);
            Font monoFont = new Font(Font.COURIER, 8, Font.BOLD, SARV_NAVY);

            boolean first = true;
            for (BatchContainer c : containers) {
                if (!first) {
                    doc.newPage();
                }
                first = false;

                // Header bar
                PdfPTable header = new PdfPTable(new float[]{3.2f, 1.8f});
                header.setWidthPercentage(100);
                PdfPCell leftHeader = new PdfPCell();
                leftHeader.setBorder(Rectangle.BOTTOM);
                leftHeader.setBorderColor(SARV_CYAN_DARK);
                leftHeader.setBorderWidthBottom(1.5f);
                leftHeader.setPaddingBottom(6);
                leftHeader.addElement(new Paragraph(mfg.getName(), titleFont));
                leftHeader.addElement(new Paragraph(
                        "Drug Lic: " + safe(mfg.getDrugLicenseNo()) + " | GSTIN: " + safe(mfg.getGstNo()),
                        labelFont));
                header.addCell(leftHeader);

                PdfPCell rightHeader = new PdfPCell();
                rightHeader.setBorder(Rectangle.BOTTOM);
                rightHeader.setBorderColor(SARV_CYAN_DARK);
                rightHeader.setBorderWidthBottom(1.5f);
                rightHeader.setHorizontalAlignment(Element.ALIGN_RIGHT);
                rightHeader.setPaddingBottom(6);
                Paragraph fmt = new Paragraph(formatNo, formatFont);
                fmt.setAlignment(Element.ALIGN_RIGHT);
                Paragraph wm = new Paragraph(watermarkText, formatFont);
                wm.setAlignment(Element.ALIGN_RIGHT);
                rightHeader.addElement(fmt);
                rightHeader.addElement(wm);
                header.addCell(rightHeader);
                doc.add(header);

                // Body table: Left regulatory metadata, Right Ed25519 signed QR
                PdfPTable body = new PdfPTable(new float[]{3.3f, 1.7f});
                body.setWidthPercentage(100);
                body.setSpacingBefore(10);

                PdfPTable meta = new PdfPTable(new float[]{1.4f, 2.6f});
                meta.setWidthPercentage(100);
                addMetaRow(meta, "API / Product", product.getName() + " (" + product.getCode() + ")", labelFont, valueFont);
                addMetaRow(meta, "UPIC", safe(product.getUpic()), labelFont, monoFont);
                addMetaRow(meta, "Batch / Lot No", batch.getBatchNo() + (batch.isLot() ? " [LOT]" : ""), labelFont, monoFont);
                addMetaRow(meta, "Container / Seal", c.getContainerNo() + " | Seal: " + safe(c.getSealNo()), labelFont, valueFont);
                addMetaRow(meta, "SSCC", safe(c.getSscc()), labelFont, monoFont);
                addMetaRow(meta, "Mfg / Exp Date",
                        safeDate(batch.getMfgDate()) + "  /  " + safeDate(batch.getExpiryDate() != null ? batch.getExpiryDate() : batch.getRetestDate()),
                        labelFont, monoFont);
                addMetaRow(meta, "Weights (" + c.getUom().getCode() + ")",
                        "Gross: " + fmtWeight(c.getGrossWeight(), precision)
                                + " | Tare: " + fmtWeight(c.getTareWeight(), precision)
                                + " | Net: " + fmtWeight(c.getNetWeight(), precision),
                        labelFont, monoFont);
                addMetaRow(meta, "Storage",
                        safe(batch.getStorageCondition() != null && !batch.getStorageCondition().isBlank()
                                ? batch.getStorageCondition()
                                : product.getStorage()),
                        labelFont, valueFont);

                PdfPCell metaCell = new PdfPCell(meta);
                metaCell.setBorder(Rectangle.NO_BORDER);
                metaCell.setPaddingRight(8);
                body.addCell(metaCell);

                String signedQr = qrSigner.buildCanonicalPayload(batch, c) + "|SIG=" + safe(c.getQrSignatureB64url());
                byte[] pngBytes = qrSigner.renderQrPng(signedQr, 220);
                Image qrImg = Image.getInstance(pngBytes);
                qrImg.scaleToFit(145, 145);
                qrImg.setAlignment(Element.ALIGN_CENTER);

                PdfPCell qrCell = new PdfPCell();
                qrCell.setBorderColor(SARV_BORDER);
                qrCell.setBackgroundColor(SARV_BG_SOFT);
                qrCell.setPadding(8);
                qrCell.setHorizontalAlignment(Element.ALIGN_CENTER);
                qrCell.addElement(qrImg);
                Paragraph keyCap = new Paragraph("Ed25519 VER=2 | " + safe(c.getQrKeyId()), new Font(Font.COURIER, 6.5f, Font.NORMAL, SARV_SLATE));
                keyCap.setAlignment(Element.ALIGN_CENTER);
                keyCap.setSpacingBefore(4);
                qrCell.addElement(keyCap);
                body.addCell(qrCell);

                doc.add(body);

                Paragraph footer = new Paragraph(
                        mfg.getAddress() + " — 21 CFR Part 11 Controlled Label",
                        new Font(Font.HELVETICA, 7, Font.NORMAL, SARV_SLATE));
                footer.setSpacingBefore(10);
                doc.add(footer);
            }

            doc.close();
            return out.toByteArray();
        } catch (DocumentException | IOException ex) {
            throw new IllegalStateException("Failed to generate label PDF", ex);
        }
    }

    public byte[] generatePackingSlipPdf(Batch batch, List<BatchContainer> containers, String watermarkText) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 32, 32, 32, 32);
        try {
            PdfWriter writer = PdfWriter.getInstance(doc, out);
            writer.setPageEvent(new DiagonalWatermarkEvent(watermarkText));
            doc.open();

            Product product = batch.getProduct();
            Manufacturer mfg = product.getManufacturer();
            short precision = batch.getUomPrecision();

            Font titleFont = new Font(Font.HELVETICA, 14, Font.BOLD, SARV_NAVY);
            Font subFont = new Font(Font.HELVETICA, 9, Font.NORMAL, SARV_SLATE);
            Font thFont = new Font(Font.HELVETICA, 8, Font.BOLD, Color.WHITE);
            Font tdFont = new Font(Font.HELVETICA, 8, Font.NORMAL, SARV_NAVY);
            Font monoFont = new Font(Font.COURIER, 8, Font.NORMAL, SARV_NAVY);

            doc.add(new Paragraph(mfg.getName() + " — PACKING SLIP", titleFont));
            doc.add(new Paragraph(
                    "Product: " + product.getName() + " | Batch: " + batch.getBatchNo()
                            + " | Sale Order: " + safe(batch.getSaleorderNo())
                            + " | Customer: " + safe(batch.getCustomerName()),
                    subFont));
            doc.add(new Paragraph(
                    "Mfg Date: " + safeDate(batch.getMfgDate())
                            + " | Exp Date: " + safeDate(batch.getExpiryDate())
                            + " | Watermark: " + watermarkText,
                    subFont));

            PdfPTable table = new PdfPTable(new float[]{1.1f, 2.2f, 1.3f, 1.1f, 1.1f, 1.1f});
            table.setWidthPercentage(100);
            table.setSpacingBefore(14);

            for (String h : new String[]{"Container", "SSCC", "Seal No", "Tare", "Gross", "Net"}) {
                PdfPCell cell = new PdfPCell(new Phrase(h, thFont));
                cell.setBackgroundColor(SARV_CYAN_DARK);
                cell.setPadding(6);
                table.addCell(cell);
            }

            BigDecimal totalNet = BigDecimal.ZERO;
            for (BatchContainer c : containers) {
                totalNet = totalNet.add(c.getNetWeight());
                addTableCell(table, c.getContainerNo(), tdFont);
                addTableCell(table, c.getSscc(), monoFont);
                addTableCell(table, safe(c.getSealNo()), tdFont);
                addTableCell(table, fmtWeight(c.getTareWeight(), precision), monoFont);
                addTableCell(table, fmtWeight(c.getGrossWeight(), precision), monoFont);
                addTableCell(table, fmtWeight(c.getNetWeight(), precision), monoFont);
            }

            doc.add(table);
            Paragraph totals = new Paragraph(
                    "Total Containers: " + containers.size() + "   |   Total Net Weight: "
                            + fmtWeight(totalNet, precision) + " " + product.getUom().getCode(),
                    new Font(Font.HELVETICA, 10, Font.BOLD, SARV_NAVY));
            totals.setSpacingBefore(12);
            doc.add(totals);

            doc.close();
            return out.toByteArray();
        } catch (DocumentException ex) {
            throw new IllegalStateException("Failed to generate packing slip PDF", ex);
        }
    }

    private static void addMetaRow(PdfPTable table, String label, String value, Font labelFont, Font valueFont) {
        PdfPCell c1 = new PdfPCell(new Phrase(label, labelFont));
        c1.setBorderColor(SARV_BORDER);
        c1.setBackgroundColor(SARV_BG_SOFT);
        c1.setPadding(4.5f);
        PdfPCell c2 = new PdfPCell(new Phrase(value, valueFont));
        c2.setBorderColor(SARV_BORDER);
        c2.setPadding(4.5f);
        table.addCell(c1);
        table.addCell(c2);
    }

    private static void addTableCell(PdfPTable table, String text, Font font) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setBorderColor(SARV_BORDER);
        cell.setPadding(5);
        table.addCell(cell);
    }

    private static String safe(String s) {
        return (s == null || s.isBlank()) ? "—" : s;
    }

    private static String safeDate(Object d) {
        return d == null ? "—" : d.toString();
    }

    private static String fmtWeight(BigDecimal v, short precision) {
        if (v == null) {
            return "0";
        }
        return v.setScale(Math.max(1, Math.min(4, precision)), RoundingMode.HALF_UP).toPlainString();
    }

    private static final class DiagonalWatermarkEvent extends PdfPageEventHelper {
        private final String watermarkText;

        private DiagonalWatermarkEvent(String watermarkText) {
            this.watermarkText = watermarkText;
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            try {
                PdfContentByte under = writer.getDirectContentUnder();
                under.saveState();
                PdfGState gs = new PdfGState();
                gs.setFillOpacity(0.14f);
                under.setGState(gs);
                BaseFont bf = BaseFont.createFont(BaseFont.HELVETICA_BOLD, BaseFont.WINANSI, BaseFont.NOT_EMBEDDED);
                Font wmFont = new Font(bf, 42, Font.BOLD, new Color(0, 119, 168));
                Rectangle pageSize = document.getPageSize();
                ColumnText.showTextAligned(
                        under,
                        Element.ALIGN_CENTER,
                        new Phrase(watermarkText, wmFont),
                        pageSize.getWidth() / 2f,
                        pageSize.getHeight() / 2f,
                        35f
                );
                under.restoreState();
            } catch (Exception ignored) {
                // Non-fatal watermark rendering guard
            }
        }
    }
}
