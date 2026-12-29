package ru.vt.piudb.controllers;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.server.ResponseStatusException;
import ru.vt.piudb.service.CatalogService;

@Controller
public class HomeController {
    private final CatalogService catalog;
    private final boolean development;

    public HomeController(CatalogService catalog, Environment environment) {
        this.catalog = catalog;
        development = environment.matchesProfiles("dev");
    }

    @GetMapping({"/", "/songs/{songId:[0-9]{1,9}}", "/patches/{patchId:[0-9]{1,9}}"})
    public String home(@PathVariable(required = false) Integer songId, @PathVariable(required = false) Integer patchId,
                       Model model, HttpServletResponse response) {
        if ((songId != null && !catalog.hasSong(songId)) || (patchId != null && !catalog.hasPatch(patchId))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        if (development) {
            response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        }
        model.addAttribute("development", development);
        return "index";
    }
}
