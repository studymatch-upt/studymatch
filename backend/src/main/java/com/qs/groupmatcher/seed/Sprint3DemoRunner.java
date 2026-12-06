package com.qs.groupmatcher.seed;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("demo")
public class Sprint3DemoRunner implements ApplicationRunner {

    private final Sprint3DemoSeeder seeder;

    public Sprint3DemoRunner(Sprint3DemoSeeder seeder) {
        this.seeder = seeder;
    }

    @Override
    public void run(ApplicationArguments args) {
        seeder.seed();
    }
}
