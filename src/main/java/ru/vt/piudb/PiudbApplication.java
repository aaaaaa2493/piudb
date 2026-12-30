package ru.vt.piudb;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.system.ApplicationHome;
import org.thymeleaf.spring6.templateresolver.SpringResourceTemplateResolver;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

@SpringBootApplication
public class PiudbApplication {

    @Autowired
    void configureTemplates(SpringResourceTemplateResolver resolver) {
        // Include JavaScript verbatim so nested arrays aren't parsed as Thymeleaf expressions.
        resolver.getRawTemplateModePatternSpec().addPattern("*.js");
    }

    public static void main(String[] args) {
        var application = new SpringApplication(PiudbApplication.class);
        var source = new ApplicationHome(PiudbApplication.class).getSource();
        if (source != null && source.isDirectory() && Files.isDirectory(Path.of("src/main/resources"))) {
            application.setDefaultProperties(Map.of("spring.profiles.default", "dev"));
        }
        application.run(args);
    }

}
