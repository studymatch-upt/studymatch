package com.qs.groupmatcher.service;

import com.qs.groupmatcher.model.Project;
import com.qs.groupmatcher.model.Role;
import com.qs.groupmatcher.model.User;
import com.qs.groupmatcher.service.grouping.MatchedStudent;
import com.qs.groupmatcher.service.grouping.StudentScores;
import com.qs.groupmatcher.service.profile.Competency;
import java.util.List;
import java.util.Map;
import java.util.stream.LongStream;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ProjectMatchingServiceTest {

    @Test
    void matchesUsingPersistedProjectWeightConfiguration() {
        var project = new Project("Project", null, 5, new User("Teacher", "teacher@school.test", Role.TEACHER));
        List<StudentScores> students = LongStream.rangeClosed(1, 4)
                .mapToObj(id -> new StudentScores(id, Map.of(Competency.DATABASES, 80.0, Competency.PROGRAMMING, 20.0)))
                .toList();
        var service = new ProjectMatchingService();

        assertThat(service.match(project, students).getFirst().members())
                .extracting(MatchedStudent::weightedScore).containsOnly(50.0);
        project.setCompetencyWeights(ProjectWeights.validate(Map.of(Competency.DATABASES, 0.5)));
        assertThat(service.match(project, students).getFirst().members())
                .extracting(MatchedStudent::weightedScore).containsOnly(80.0);
    }
}
