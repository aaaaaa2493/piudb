package ru.vt.piudb;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.system.ApplicationHome;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

@SpringBootApplication
public class PiudbApplication {

    public static void main(String[] args) {
        var application = new SpringApplication(PiudbApplication.class);
        var source = new ApplicationHome(PiudbApplication.class).getSource();
        if (source != null && source.isDirectory() && Files.isDirectory(Path.of("src/main/resources"))) {
            application.setDefaultProperties(Map.of("spring.profiles.default", "dev"));
        }
        application.run(args);
    }

}
