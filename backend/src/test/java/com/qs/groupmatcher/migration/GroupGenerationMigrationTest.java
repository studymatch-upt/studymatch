package com.qs.groupmatcher.migration;

import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.LocalDateTime;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class GroupGenerationMigrationTest {

    @Test
    void backfillsLegacyGroupsWithoutChangingTheirIdsOrMembership() throws SQLException {
        String url = "jdbc:h2:mem:generation_migration;MODE=MySQL;DATABASE_TO_LOWER=TRUE";
        try (var connection = DriverManager.getConnection(url, "sa", "");
             var statement = connection.createStatement()) {
            var migrations = Flyway.configure().dataSource(url, "sa", "")
                    .locations("classpath:db/migration", "classpath:db/seed");
            migrations.target("100").load().migrate();
            statement.executeUpdate("""
                    INSERT INTO project (id, name, group_size, teacher_id, created_at)
                    VALUES (20, 'Legacy project', 4, 1, '2026-10-10 09:15:00.123456'),
                           (21, 'Project without groups', 4, 1, '2026-10-11 00:00:00')
                    """);
            statement.executeUpdate("INSERT INTO project_group (id, project_id, group_number) VALUES (51, 20, 1), (52, 20, 2)");
            statement.executeUpdate("INSERT INTO project_group_member (group_id, student_id) VALUES (51, 3), (52, 4), (52, 5)");
            migrations.target("latest").load().migrate();

            try (var generations = statement.executeQuery("SELECT * FROM group_generation")) {
                assertThat(generations.next()).isTrue();
                assertThat(generations.getLong("project_id")).isEqualTo(20);
                assertThat(generations.getObject("generated_at", LocalDateTime.class))
                        .isEqualTo(LocalDateTime.parse("2026-10-10T09:15:00.123456"));
                assertThat(generations.next()).isFalse();
            }
            try (var groups = statement.executeQuery("""
                    SELECT g.id, g.group_number, m.student_id, g.result_snapshot
                    FROM project_group g JOIN project_group_member m ON m.group_id = g.id
                    JOIN group_generation gen ON gen.id = g.generation_id
                    WHERE gen.project_id = 20 ORDER BY g.id, m.student_id
                    """)) {
                for (long[] expected : new long[][] {{51, 1, 3}, {52, 2, 4}, {52, 2, 5}}) {
                    assertThat(groups.next()).isTrue();
                    assertThat(groups.getLong("id")).isEqualTo(expected[0]);
                    assertThat(groups.getInt("group_number")).isEqualTo((int) expected[1]);
                    assertThat(groups.getLong("student_id")).isEqualTo(expected[2]);
                    assertThat(groups.getString("result_snapshot")).isNull();
                }
                assertThat(groups.next()).isFalse();
            }
            try (var roster = statement.executeQuery("SELECT student_id FROM project_student WHERE project_id = 20 ORDER BY student_id")) {
                for (long student : new long[] {3, 4, 5}) {
                    assertThat(roster.next()).isTrue();
                    assertThat(roster.getLong("student_id")).isEqualTo(student);
                }
                assertThat(roster.next()).isFalse();
            }
        }
    }
}
