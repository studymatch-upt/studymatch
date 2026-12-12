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
import java.util.ArrayList;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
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
    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;

    @Test
    void seedsOneReproducibleRosterWithOfficialProfiles() {
        long initialCount = users.count();
        long carlaId = users.findByEmail("carla@school.test").orElseThrow().getId();
        long diogoId = users.findByEmail("diogo@school.test").orElseThrow().getId();
        seeder.seed();
        seeder.seed();
        assertThat(users.count()).isEqualTo(initialCount + 12);

        var teacher = users.findByEmail(Sprint3DemoSeeder.TEACHER_EMAIL).orElseThrow();
        assertThat(teacher.getName()).isEqualTo("Fátima Leal");
        assertThat(users.findByEmail("ana.teacher@school.test").orElseThrow().getId()).isNotEqualTo(teacher.getId());
        assertThat(users.findByEmail("bruno.teacher@school.test")).isPresent();
        long teacherId = teacher.getId();
        assertThat(projectService.listProjectsForTeacher(teacherId)).hasSize(1);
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
        var ana = users.findByEmail("ana.teacher@school.test").orElseThrow();
        var legacy = projectService.createProject(new CreateProjectRequest(
                "Sprint 3 · Trabalho de Qualidade de Software", null, null, ana.getId(), roster));
        var legacyGeneration = generations.generate(legacy.id());
        seeder.seed();
        assertThat(generations.get(project.getId(), generation.id())).isEqualTo(generation);
        assertThat(generations.get(legacy.id(), legacyGeneration.id())).isEqualTo(legacyGeneration);
        var smaller = projectService.createProject(new CreateProjectRequest(
                "Twenty students", null, null, teacherId, List.copyOf(roster.subList(0, 20))));
        assertThat(generations.generate(smaller.id()).groups()).extracting(group -> group.members().size())
                .containsExactly(5, 5, 5, 5);
    }

    @Test
    void discoversFatimaAndKeepsRealGenerationSnapshotsThroughTheApi() throws Exception {
        seeder.seed();
        var teachers = json.readTree(mvc.perform(get("/api/users").param("role", "TEACHER"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
        var teacherIds = new ArrayList<Long>();
        for (var teacher : teachers) {
            if (teacher.path("email").asString().equals(Sprint3DemoSeeder.TEACHER_EMAIL)) {
                teacherIds.add(teacher.path("id").asLong());
            }
        }
        assertThat(teacherIds).hasSize(1);
        var summaries = json.readTree(mvc.perform(get("/api/projects").param("teacherId", teacherIds.getFirst().toString()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
        assertThat(summaries.size()).isEqualTo(1);
        String path = "/api/projects/" + summaries.get(0).path("id").asLong();
        var detail = json.readTree(mvc.perform(get(path)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray());
        assertThat(detail.path("students").size()).isEqualTo(23);
        mvc.perform(put(path + "/weights").contentType(MediaType.APPLICATION_JSON)
                .content("{\"competencyWeights\":{\"PROGRAMMING\":0.6,\"DATABASES\":0.4}}"))
                .andExpect(status().isOk());

        String history = path + "/generations";
        var first = json.readTree(mvc.perform(post(history)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsByteArray());
        var sizes = new ArrayList<Integer>();
        var memberIds = new ArrayList<Long>();
        for (var group : first.path("groups")) {
            sizes.add(group.path("members").size());
            assertThat(group.path("explanation").path("competencyAverages").size()).isEqualTo(6);
            group.path("members").forEach(member -> memberIds.add(member.path("id").asLong()));
        }
        assertThat(sizes).containsExactly(5, 5, 5, 4, 4);
        var approvedIds = new ArrayList<Long>();
        detail.path("students").forEach(student -> approvedIds.add(student.path("id").asLong()));
        assertThat(memberIds).doesNotHaveDuplicates().containsExactlyInAnyOrderElementsOf(approvedIds);

        mvc.perform(post(history)).andExpect(status().isCreated());
        var snapshots = json.readTree(mvc.perform(get(history)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray());
        var preserved = json.readTree(mvc.perform(get(history + "/" + first.path("id").asLong()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
        assertThat(snapshots.size()).isEqualTo(2);
        assertThat(preserved).isEqualTo(first);
    }
}
