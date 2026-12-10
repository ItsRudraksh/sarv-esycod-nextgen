package com.esycod.platform.search;

import com.esycod.platform.search.GlobalSearchDtos.GlobalSearchResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Authenticated global search endpoint for the Cmd+K Command Palette.
 */
@RestController
@RequestMapping("/api/v1/search")
public class GlobalSearchController {

    private final GlobalSearchRepository globalSearchRepository;

    public GlobalSearchController(GlobalSearchRepository globalSearchRepository) {
        this.globalSearchRepository = globalSearchRepository;
    }

    @GetMapping
    public GlobalSearchResponse search(
            @RequestParam(name = "q", defaultValue = "") String q,
            @RequestParam(name = "limit", defaultValue = "12") int limit
    ) {
        return globalSearchRepository.search(q, limit);
    }
}
