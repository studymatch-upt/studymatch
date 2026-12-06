package com.qs.groupmatcher.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.qs.groupmatcher.dto.QuestionnaireRequest;
import com.qs.groupmatcher.model.Role;
import com.qs.groupmatcher.model.User;
import com.qs.groupmatcher.repository.UserRepository;
import com.qs.groupmatcher.service.GroupGenerationService;
import com.qs.groupmatcher.service.QuestionnaireService;
import com.qs.groupmatcher.service.profile.Competency;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

/**
 * Full stack: HTTP -> controller -> service -> JPA -> Flyway-migrated H2 database.
 * Uses the seeded demo users. Each test rolls back.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ProjectApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    private long teacherId;
    private List<Long> studentIds;

    @BeforeEach
    void loadSeedUsers() {
        teacherId = userRepository.findByRoleOrderByNameAsc(Role.TEACHER).getFirst().getId();
        studentIds = userRepository.findByRoleOrderByNameAsc(Role.STUDENT).stream().map(User::getId).toList();
    }

    @Autowired private EntityManager entityManager;
    @Autowired private QuestionnaireService questionnaires;
    @Autowired private ObjectMapper json;
    @Autowired private GroupGenerationService generations;
    @Autowired private PlatformTransactionManager transactions;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void projectCreationStoresRosterAndGenerationIsExplicit() throws Exception {
        String project = create("Software Quality", studentIds.subList(0, 9));
        mockMvc.perform(get(project)).andExpect(status().isOk())
                .andExpect(jsonPath("$.groups", hasSize(0)))
                .andExpect(jsonPath("$.students", hasSize(9)))
                .andExpect(jsonPath("$.competencyWeights.PROGRAMMING").value(1.0));
        mockMvc.perform(get(project + "/generations")).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        questionnaires.replace(studentIds.getFirst(), new QuestionnaireRequest(Map.of(Competency.DESIGN_AND_UX, 4)));
        String generation = mockMvc.perform(post(project + "/generations")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.groups[0].members", hasSize(5)))
                .andExpect(jsonPath("$.groups[1].members", hasSize(4)))
                .andExpect(jsonPath("$.groups[0].explanation.competencyAverages.DESIGN_AND_UX").value(75.0))
                .andExpect(jsonPath("$.groups[0].explanation.studentsWithoutData", hasSize(4)))
                .andReturn().getResponse().getHeader("Location");
        reload();
        mockMvc.perform(get(generation)).andExpect(status().isOk())
                .andExpect(jsonPath("$.groups", hasSize(2)));
        mockMvc.perform(get("/api/projects").param("teacherId", String.valueOf(teacherId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].groupCount").value(2))
                .andExpect(jsonPath("$[0].studentCount").value(9));
    }

    @Test
    void generatesWithEqualWeightsUntilAProjectWeightIsChanged() throws Exception {
        List<Long> roster = studentIds.subList(0, 4);
        for (Long student : roster) {
            questionnaires.replace(student, new QuestionnaireRequest(Map.of(
                    Competency.PROGRAMMING, 1, Competency.DATABASES, 5)));
        }
        String project = create("Default matching weights", roster);
        mockMvc.perform(post(project + "/generations")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.groups[0].explanation.groupScore").value(50.0));
        updateWeights(project, "{\"competencyWeights\":{\"DATABASES\":0.5}}");
        mockMvc.perform(post(project + "/generations")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.groups[0].explanation.groupScore").value(100.0));
    }

    @Test
    void snapshotsRemainStableAfterUpdatingWeightsAndProfiles() throws Exception {
        List<Long> roster = studentIds.subList(0, 8);
        for (Long student : roster) {
            questionnaires.replace(student, new QuestionnaireRequest(Map.of(
                    Competency.PROGRAMMING, 5, Competency.DATABASES, 1)));
        }
        String project = create("History", roster);
        updateWeights(project, "{\"competencyWeights\":{\"PROGRAMMING\":0.3}}");
        var first = mockMvc.perform(post(project + "/generations")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.groups[0].members", hasSize(4)))
                .andExpect(jsonPath("$.groups[1].members", hasSize(4)))
                .andExpect(jsonPath("$.groups[0].explanation.groupScore").value(100.0))
                .andExpect(jsonPath("$.groups[0].explanation.overallScore").value(100.0))
                .andExpect(jsonPath("$.groups[0].explanation.difference").value(0.0))
                .andExpect(jsonPath("$.groups[0].explanation.competencyAverages.DATABASES").value(0.0))
                .andExpect(jsonPath("$.groups[0].explanation.strengths." + roster.getFirst()).value("PROGRAMMING"))
                .andReturn().getResponse();
        updateWeights(project, "{\"competencyWeights\":{\"DATABASES\":0.5}}");
        mockMvc.perform(post(project + "/generations")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.groups[0].explanation.groupScore").value(0.0));
        for (Long student : roster) {
            questionnaires.replace(student, new QuestionnaireRequest(Map.of(Competency.DATABASES, 3)));
        }
        mockMvc.perform(post(project + "/generations")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.groups[0].explanation.groupScore").value(50.0))
                .andExpect(jsonPath("$.groups[0].explanation.missingCompetencies[0]").value("DATABASES"));
        reload();
        var previous = mockMvc.perform(get(first.getHeader("Location"))).andExpect(status().isOk())
                .andReturn().getResponse();
        assertThat(json.readTree(previous.getContentAsString())).isEqualTo(json.readTree(first.getContentAsString()));
        mockMvc.perform(get(project + "/generations")).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].groupCount").value(2));
        String other = create("Other", roster);
        mockMvc.perform(get(other + "/generations/" + json.readTree(first.getContentAsString()).get("id").asLong()))
                .andExpect(status().isNotFound());
    }

    @Test
    void rejectsDuplicateStudentsAndLeavesNoGenerationForImpossibleRosters() throws Exception {
        String project = create("Incompatible", studentIds.subList(0, 6));
        mockMvc.perform(post(project + "/generations")).andExpect(status().is(422));
        mockMvc.perform(get(project + "/generations")).andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON)
                        .content(createBody("Duplicate", 5, teacherId, List.of(studentIds.getFirst(), studentIds.getFirst()))))
                .andExpect(status().is(422));
        mockMvc.perform(post("/api/projects/999999/generations")).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/projects/999999/generations")).andExpect(status().isNotFound());
        mockMvc.perform(get(project + "/generations/999999")).andExpect(status().isNotFound());
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void rollbackAfterWritingGroupsPreservesTheCommittedGeneration() throws Exception {
        String project = create("Transaction test", studentIds.subList(0, 8));
        long projectId = Long.parseLong(project.substring(project.lastIndexOf('/') + 1));
        try {
            var baseline = generations.generate(projectId);
            var transaction = new TransactionTemplate(transactions);
            assertThatThrownBy(() -> transaction.executeWithoutResult(status -> {
                var pending = generations.generate(projectId);
                entityManager.flush();
                assertThat(pending.groups()).hasSize(2);
                assertThat(generations.list(projectId)).hasSize(2);
                throw new IllegalStateException("Abort after persisting groups");
            })).isInstanceOf(IllegalStateException.class).hasMessage("Abort after persisting groups");

            assertThat(generations.list(projectId)).extracting(summary -> summary.id()).containsExactly(baseline.id());
            assertThat(generations.get(projectId, baseline.id())).isEqualTo(baseline);
        } finally {
            jdbc.update("delete from project where id = ?", projectId);
        }
    }

    private String create(String name, List<Long> students) throws Exception {
        return mockMvc.perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON)
                        .content(createBody(name, 5, teacherId, students)))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", containsString("/api/projects/")))
                .andReturn().getResponse().getHeader("Location");
    }

    private void updateWeights(String project, String body) throws Exception {
        mockMvc.perform(put(project + "/weights").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk());
        reload();
    }

    private void reload() {
        entityManager.flush();
        entityManager.clear();
    }

    @Test
    void invalidPayloadReturnsFieldErrors() throws Exception {
        mockMvc.perform(post("/api/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody("", 0, teacherId, List.of())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Validation failed"))
                .andExpect(jsonPath("$.fieldErrors.name").exists())
                .andExpect(jsonPath("$.fieldErrors.groupSize").exists())
                .andExpect(jsonPath("$.fieldErrors.studentIds").exists());
    }

    @Test
    void studentCannotCreateProject() throws Exception {
        mockMvc.perform(post("/api/projects")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createBody("P", 2, studentIds.getFirst(), studentIds.subList(1, 3))))
                .andExpect(status().is(422));
    }

    @Test
    void unknownProjectReturns404() throws Exception {
        mockMvc.perform(get("/api/projects/999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Project 999999 not found"));
    }

    @Test
    void listsStudents() throws Exception {
        mockMvc.perform(get("/api/users").param("role", "STUDENT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(studentIds.size())))
                .andExpect(jsonPath("$[0].role").value("STUDENT"));
    }

    private static String createBody(String name, int groupSize, long teacherId, List<Long> studentIds) {
        String ids = studentIds.stream().map(String::valueOf).collect(Collectors.joining(","));
        return """
                {"name": "%s", "description": "Integration test", "groupSize": %d,
                 "teacherId": %d, "studentIds": [%s]}
                """.formatted(name, groupSize, teacherId, ids);
    }
}
