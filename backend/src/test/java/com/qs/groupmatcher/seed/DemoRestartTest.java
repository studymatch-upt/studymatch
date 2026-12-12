package com.qs.groupmatcher.seed;

import com.qs.groupmatcher.GroupMatcherApplication;
import com.qs.groupmatcher.dto.CourseUnitRequest;
import com.qs.groupmatcher.dto.CreateProjectRequest;
import com.qs.groupmatcher.dto.ProjectDetailResponse;
import com.qs.groupmatcher.model.Role;
import com.qs.groupmatcher.repository.UserRepository;
import com.qs.groupmatcher.service.CourseUnitService;
import com.qs.groupmatcher.service.GroupGenerationService;
import com.qs.groupmatcher.service.ProjectService;
import com.qs.groupmatcher.service.profile.Competency;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DemoRestartTest {

    private static final String DEMO_URL = "jdbc:h2:mem:group_matcher_demo;MODE=MySQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1";

    @Test
    void restartRecreatesTheRosterAndClearsPreviousDemoProjectsAndGenerations() {
        try (var context = startDemo()) {
            var prepared = verifyInitialProject(context);
            var projects = context.getBean(ProjectService.class);
            var students = prepared.students().stream().map(student -> student.id()).toList();
            var copy = projects.createProject(new CreateProjectRequest(prepared.name(), prepared.description(),
                    prepared.groupSize(), prepared.teacher().id(), students));
            var generations = context.getBean(GroupGenerationService.class);
            var first = generations.generate(copy.id());
            assertThat(first.groups()).extracting(group -> group.members().size()).containsExactly(5, 5, 5, 4, 4);
            assertThat(first.groups().stream().flatMap(group -> group.members().stream()).map(member -> member.name()))
                    .containsOnlyOnce("Alice Martins");
            assertThat(generations.list(copy.id())).hasSize(1);
            var courses = context.getBean(CourseUnitService.class);
            courses.create(new CourseUnitRequest("WEB", "Desenvolvimento Web", 3, 1, Map.of(Competency.PROGRAMMING, 0.8)));
            assertThat(courses.list()).extracting(course -> course.code()).contains("WEB");
        }

        try (var context = startDemo()) {
            verifyInitialProject(context);
        }
    }

    @Test
    void resetRejectsTheDevelopmentDatabase() {
        var flyway = Flyway.configure().dataSource("jdbc:h2:mem:group_matcher;DATABASE_TO_LOWER=TRUE", "sa", "")
                .cleanDisabled(false).load();
        assertThatThrownBy(() -> new DemoDatabaseConfiguration().resetDemoDatabase().migrate(flyway))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("isolated group_matcher_demo");
    }

    private static ConfigurableApplicationContext startDemo() {
        return new SpringApplicationBuilder(GroupMatcherApplication.class).profiles("demo").web(WebApplicationType.NONE)
                .run("--spring.datasource.url=" + DEMO_URL, "--spring.datasource.username=sa", "--spring.datasource.password=");
    }

    private static ProjectDetailResponse verifyInitialProject(ConfigurableApplicationContext context) {
        var users = context.getBean(UserRepository.class);
        var teachers = users.findByRoleOrderByNameAsc(Role.TEACHER);
        assertThat(teachers).extracting(user -> user.getName()).containsExactly("Fátima Leal");
        assertThat(users.findByRoleOrderByNameAsc(Role.STUDENT)).hasSize(23);
        assertThat(context.getBean(CourseUnitService.class).list()).extracting(course -> course.code())
                .containsExactlyInAnyOrder("AM", "AED", "BD", "LAM", "QS", "GP");
        var projects = context.getBean(ProjectService.class);
        var summaries = projects.listProjectsForTeacher(teachers.getFirst().getId());
        assertThat(summaries).extracting(summary -> summary.name()).containsExactly(Sprint3DemoSeeder.PROJECT_NAME);
        var project = projects.getProject(summaries.getFirst().id());
        assertThat(project.students()).hasSize(23).anySatisfy(student -> assertThat(student.name()).isEqualTo("Alice Martins"));
        assertThat(context.getBean(GroupGenerationService.class).list(project.id())).isEmpty();
        return project;
    }
}
