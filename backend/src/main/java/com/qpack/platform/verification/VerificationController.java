package com.qpack.platform.verification;

import com.qpack.platform.security.QpackUserDetails;
import com.qpack.platform.verification.VerificationDtos.PublicVerifyResponse;
import com.qpack.platform.verification.VerificationDtos.QrVerificationDto;
import com.qpack.platform.verification.VerificationDtos.QrVerifyRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class VerificationController {

    private final VerificationService verificationService;

    public VerificationController(VerificationService verificationService) {
        this.verificationService = verificationService;
    }

    @GetMapping({"/api/v1/public/verify/{sscc}", "/verify/{sscc}"})
    public PublicVerifyResponse publicVerify(
            @PathVariable String sscc,
            @RequestParam(name = "s", required = false) String signature
    ) {
        return verificationService.publicVerify(sscc, signature);
    }

    @GetMapping("/api/v1/batches/{batchId}/verifications")
    public List<QrVerificationDto> listVerifications(@PathVariable Long batchId) {
        return verificationService.listVerifications(batchId);
    }

    @PreAuthorize("@perm.canManageBatch(authentication)")
    @PostMapping("/api/v1/batches/{batchId}/verify-qr")
    public QrVerificationDto verifyQr(
            @PathVariable Long batchId,
            @Valid @RequestBody QrVerifyRequest body,
            @AuthenticationPrincipal QpackUserDetails actor,
            HttpServletRequest request
    ) {
        return verificationService.verifyQr(batchId, body, actor, request);
    }
}
