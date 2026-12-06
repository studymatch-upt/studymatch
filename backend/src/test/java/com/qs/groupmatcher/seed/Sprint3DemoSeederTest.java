package com.qs.groupmatcher.seed;

import com.qs.groupmatcher.dto.CreateProjectRequest;
import com.qs.groupmatcher.repository.EnrollmentRepository;
import com.qs.groupmatcher.repository.ProjectRepository;
import com.qs.groupmatcher.repository.UserRepository;
import com.qs.groupmatcher.service.GroupGenerationService;
import com.qs.groupmatcher.service.ProjectService;
import com.qs.groupmatcher.service.QuestionnaireService;
import com.qs.groupmatcher.service.StudentProfileService;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class Sprint3DemoSeederTest {

    @Autowired private Sprint3DemoSeeder seeder;
    @Autowired private UserRepository users;
    @Autowired private ProjectRepository projects;
    @Autowired private QuestionnaireService questionnaires;
    @Autowired private StudentProfileService profiles;
    @Autowired private GroupGenerationService generations;
    @Autowired private EnrollmentRepository enrollments;
    @Autowired private ProjectService projectService;

    @Test
    void seedsOneReproducibleRosterWithOfficialProfiles() {
        long initialCount = users.count();
        long carlaId = users.findByEmail("carla@school.test").orElseThrow().getId();
        long diogoId = users.findByEmail("diogo@school.test").orElseThrow().getId();
        seeder.seed();
        seeder.seed();
        assertThat(users.count()).isEqualTo(initialCount + 11);

        long teacherId = users.findByEmail("ana.teacher@school.test").orElseThrow().getId();
        var project = projects.findFirstByTeacherIdAndNameOrderByIdAsc(teacherId, Sprint3DemoSeeder.PROJECT_NAME).orElseThrow();
        assertThat(project.getStudents()).hasSize(23).extracting(user -> user.getId()).contains(carlaId, diogoId);
        assertThat(enrollments.findWithCourseUnitByStudentId(carlaId)).hasSize(4);
        assertThat(project.getStudents()).extracting(user -> user.getStudentNumber()).doesNotHaveDuplicates();
        assertThat(project.getStudents()).extracting(user -> user.getEmail()).doesNotHaveDuplicates();
        for (var student : project.getStudents()) {
            assertThat(questionnaires.get(student.getId()).answers()).hasSize(6)
                    .allSatisfy((competency, answer) -> assertThat(answer).isBetween(1, 5));
            assertThat(profiles.profileOf(student.getId()).scores()).hasSize(6)
                    .allSatisfy((competency, score) -> assertThat(score).isBetween(0.0, 100.0));
            assertThat(enrollments.findWithCourseUnitByStudentId(student.getId())).hasSizeBetween(2, 6)
                    .allSatisfy(enrollment -> assertThat(enrollment.getGrade()).isBetween(BigDecimal.ZERO, BigDecimal.valueOf(20)));
        }
        assertThat(project.getStudents().stream().map(user -> profiles.profileOf(user.getId()).completedCourseUnits())
                .distinct().toList()).hasSize(5);
        var generation = generations.generate(project.getId());
        assertThat(generation.groups()).extracting(group -> group.members().size()).containsExactly(5, 5, 5, 4, 4);
        var roster = project.getStudents().stream().map(user -> user.getId()).toList();
        assertThat(generation.groups().stream().flatMap(group -> group.members().stream())
                .map(member -> member.id()).toList()).containsExactlyInAnyOrderElementsOf(roster);
        var smaller = projectService.createProject(new CreateProjectRequest(
                "Twenty students", null, null, teacherId, List.copyOf(roster.subList(0, 20))));
        assertThat(generations.generate(smaller.id()).groups()).extracting(group -> group.members().size())
                .containsExactly(5, 5, 5, 5);
    }
}
