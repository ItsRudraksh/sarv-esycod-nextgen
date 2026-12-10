package com.esycod.platform.printing;

import com.esycod.platform.printing.PrintDtos.ContainerQrPayloadDto;
import com.esycod.platform.printing.PrintDtos.PrintEventDto;
import com.esycod.platform.printing.PrintDtos.PrintRequest;
import com.esycod.platform.printing.PrintingService.GeneratedPrintDocument;
import com.esycod.platform.security.EsycodUserDetails;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/batches/{batchId}")
public class PrintingController {

    private final PrintingService printingService;

    public PrintingController(PrintingService printingService) {
        this.printingService = printingService;
    }

    @GetMapping("/print-events")
    public List<PrintEventDto> listPrintEvents(@PathVariable Long batchId) {
        return printingService.listPrintEvents(batchId);
    }

    @GetMapping("/qr-payloads")
    public List<ContainerQrPayloadDto> getQrPayloads(@PathVariable Long batchId) {
        return printingService.getSignedQrPayloads(batchId);
    }

    @PostMapping("/print-events")
    public ResponseEntity<byte[]> createPrintEvent(
            @PathVariable Long batchId,
            @Valid @RequestBody PrintRequest body,
            Authentication authentication,
            @AuthenticationPrincipal EsycodUserDetails actor,
            HttpServletRequest request
    ) {
        GeneratedPrintDocument doc = printingService.executePrint(batchId, body, authentication, actor, request);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType(doc.contentType()));
        headers.setContentDisposition(ContentDisposition.attachment().filename(doc.filename()).build());
        headers.set("X-Print-Event-Id", String.valueOf(doc.printEventId()));
        headers.set("X-Copy-Number", String.valueOf(doc.copyNumber()));
        headers.set("X-Watermark", doc.watermark());
        headers.set("Access-Control-Expose-Headers", "X-Print-Event-Id, X-Copy-Number, X-Watermark, Content-Disposition");
        return ResponseEntity.ok().headers(headers).body(doc.bytes());
    }
}
