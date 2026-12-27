package ru.vt.piudb.controllers;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class HomeController {
    private final boolean development;

    public HomeController(Environment environment) {
        development = environment.matchesProfiles("dev");
    }

    @GetMapping({"/", "/songs/{songId:[0-9]+}"})
    public String home(Model model, HttpServletResponse response) {
        if (development) {
            response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        }
        model.addAttribute("development", development);
        return "index";
    }
}
