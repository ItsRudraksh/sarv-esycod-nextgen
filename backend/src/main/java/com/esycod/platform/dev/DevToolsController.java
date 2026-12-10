package com.esycod.platform.dev;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Dev-only controller for inspecting and re-seeding the realistic ESYCOD NextGen dataset.
 * Never registered outside the "dev" Spring profile.
 */
@RestController
@Profile("dev")
@RequestMapping("/api/v1/dev")
public class DevToolsController {

    private final DevSampleDataSeeder devSampleDataSeeder;

    public DevToolsController(DevSampleDataSeeder devSampleDataSeeder) {
        this.devSampleDataSeeder = devSampleDataSeeder;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("devMode", true);
        out.put("profile", "dev");
        return out;
    }

    @PostMapping("/seed")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> seed() {
        Map<String, Object> counts = devSampleDataSeeder.ensureSeeded();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("status", "seeded");
        out.put("counts", counts);
        return out;
    }
}
