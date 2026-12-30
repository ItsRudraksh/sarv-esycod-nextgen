package com.esycod.platform.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import java.util.List;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConditionalOnProperty(
        name = "springdoc.swagger-ui.enabled",
        havingValue = "true",
        matchIfMissing = true
)
public class OpenApiConfig {

    @Bean
    OpenAPI esycodOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("ESYCOD NextGen API")
                        .version("1.0.0")
                        .description(
                                "21 CFR Part 11 & EU Annex 11 pharmaceutical API batch traceability, "
                                        + "QA checklist sign-off, Ed25519-signed QR label generation, "
                                        + "and tamper-evident audit ledger for M/s Sarv Biolabs Private Limited.\n\n"
                                        + "**Authentication**: Sign in via `POST /api/v1/auth/login` (cookie `ESYCOD_SESSION`). "
                                        + "For state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`), fetch a CSRF token "
                                        + "from `GET /api/v1/auth/csrf` and pass it in the `X-XSRF-TOKEN` header."
                        )
                        .contact(new Contact()
                                .name("M/s Sarv Biolabs Private Limited — IT & QA Systems")
                                .email("itsupport@sarvbiolabs.com"))
                        .license(new License()
                                .name("Proprietary — M/s Sarv Biolabs Private Limited")))
                .servers(List.of(
                        new Server().url("http://localhost:8080").description("Local Backend (Spring Boot)"),
                        new Server().url("http://localhost:5173").description("Local Dev Proxy (Vite)")
                ))
                .components(new Components()
                        .addSecuritySchemes(
                                "sessionCookie",
                                new SecurityScheme()
                                        .type(SecurityScheme.Type.APIKEY)
                                        .in(SecurityScheme.In.COOKIE)
                                        .name("ESYCOD_SESSION")
                                        .description("HttpOnly Spring Session JDBC cookie issued by POST /api/v1/auth/login")
                        )
                        .addSecuritySchemes(
                                "csrfHeader",
                                new SecurityScheme()
                                        .type(SecurityScheme.Type.APIKEY)
                                        .in(SecurityScheme.In.HEADER)
                                        .name("X-XSRF-TOKEN")
                                        .description("CSRF token from XSRF-TOKEN cookie (GET /api/v1/auth/csrf)")
                        ))
                .addSecurityItem(new SecurityRequirement()
                        .addList("sessionCookie")
                        .addList("csrfHeader"));
    }
}
