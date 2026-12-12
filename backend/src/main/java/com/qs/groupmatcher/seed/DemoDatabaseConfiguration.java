package com.qs.groupmatcher.seed;

import java.sql.SQLException;
import java.util.Arrays;
import org.springframework.boot.flyway.autoconfigure.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

@Configuration(proxyBeanMethods = false)
@Profile("demo")
class DemoDatabaseConfiguration {

    private static final String DEMO_DATABASE = "group_matcher_demo";

    @Bean
    FlywayMigrationStrategy resetDemoDatabase() {
        return flyway -> {
            var config = flyway.getConfiguration();
            try (var connection = config.getDataSource().getConnection()) {
                if (!DEMO_DATABASE.equals(connection.getCatalog())
                        || config.getDefaultSchema() != null && !DEMO_DATABASE.equals(config.getDefaultSchema())
                        || Arrays.stream(config.getSchemas()).anyMatch(schema -> !DEMO_DATABASE.equals(schema))) {
                    throw new IllegalStateException("The demo profile requires the isolated group_matcher_demo database");
                }
            } catch (SQLException cause) {
                throw new IllegalStateException("Cannot verify the demo database", cause);
            }
            flyway.clean();
            flyway.migrate();
        };
    }
}
