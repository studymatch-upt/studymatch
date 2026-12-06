package com.qs.groupmatcher.controller;

import com.qs.groupmatcher.model.Role;
import com.qs.groupmatcher.repository.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ProjectWeightsApiIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private UserRepository users;
    @Autowired private EntityManager entityManager;

    @Test
    void persistsCustomWeightsAndCanResetToDefaults() throws Exception {
        String project = create(",\"competencyWeights\":{\"DATABASES\":0.5}");
        reload();
        mvc.perform(get(project)).andExpect(jsonPath("$.competencyWeights.DATABASES").value(0.5));
        mvc.perform(put(project + "/weights").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"competencyWeights\":{\"PROGRAMMING\":0.3}}"))
                .andExpect(status().isOk());
        reload();
        mvc.perform(get(project)).andExpect(jsonPath("$.competencyWeights.PROGRAMMING").value(0.3))
                .andExpect(jsonPath("$.competencyWeights.DATABASES").doesNotExist());
        mvc.perform(put(project + "/weights").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());
        reload();
        mvc.perform(get(project)).andExpect(jsonPath("$.competencyWeights.DATABASES").value(1.0));
    }

    @Test
    void defaultsAreExposedAndInvalidWeightsAreRejected() throws Exception {
        String project = create("");
        mvc.perform(get(project)).andExpect(jsonPath("$.competencyWeights.PROGRAMMING").value(1.0));
        for (String invalid : new String[] {"{}", "{\"DATABASES\":0}", "{\"DATABASES\":1.1}", "{\"DATABASES\":\"NaN\"}"}) {
            mvc.perform(put(project + "/weights").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"competencyWeights\":" + invalid + "}"))
                    .andExpect(result -> assertThat(result.getResponse().getStatus()).isIn(400, 422));
        }
    }

    private String create(String weights) throws Exception {
        long teacher = users.findByRoleOrderByNameAsc(Role.TEACHER).getFirst().getId();
        long student = users.findByRoleOrderByNameAsc(Role.STUDENT).getFirst().getId();
        String body = """
                {"name":"Weights","teacherId":%d,"studentIds":[%d],"groupSize":5%s}
                """.formatted(teacher, student, weights);
        return mvc.perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn().getResponse().getHeader("Location");
    }

    private void reload() {
        entityManager.flush();
        entityManager.clear();
    }
}
