package com.esycod.platform.common;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RootController {

    private final boolean swaggerEnabled;

    public RootController(
            @Value("${springdoc.swagger-ui.enabled:false}") boolean swaggerEnabled) {
        this.swaggerEnabled = swaggerEnabled;
    }

    @GetMapping("/")
    public ResponseEntity<?> index(HttpServletRequest request) {
        String accept = request.getHeader(HttpHeaders.ACCEPT);
        if (swaggerEnabled && accept != null && accept.contains("text/html")) {
            return ResponseEntity.status(HttpStatus.FOUND)
                    .location(URI.create("/swagger-ui.html"))
                    .build();
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("service", "ESYCOD NextGen API");
        body.put("company", "M/s Sarv Biolabs Private Limited");
        body.put("status", "UP");
        body.put("health", "/api/v1/health");
        if (swaggerEnabled) {
            body.put("swaggerUi", "/swagger-ui.html");
            body.put("openApiSpec", "/v3/api-docs");
        }
        return ResponseEntity.ok(body);
    }
}
