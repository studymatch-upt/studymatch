package com.qs.groupmatcher.service.grouping;

import static com.qs.groupmatcher.service.profile.Competency.COMMUNICATION;
import static com.qs.groupmatcher.service.profile.Competency.DATABASES;
import static com.qs.groupmatcher.service.profile.Competency.DESIGN_AND_UX;
import static com.qs.groupmatcher.service.profile.Competency.PROGRAMMING;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.entry;

import com.qs.groupmatcher.service.profile.Competency;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class GroupExplainerTest {

    private final GroupExplainer explainer = new GroupExplainer();

    @Test
    @DisplayName("competency averages: the average of each competency in the group")
    void competencyAverages() {
        MatchedGroup group = group(
                member(1L, 60, Map.of(PROGRAMMING, 80.0, DATABASES, 60.0)),
                member(2L, 60, Map.of(PROGRAMMING, 60.0, DATABASES, 90.0)),
                member(3L, 60, Map.of(PROGRAMMING, 70.0)),
                member(4L, 60, Map.of(PROGRAMMING, 50.0)));

        GroupExplanation explanation = explainer.explain(List.of(group), null).get(0);

        // Programming: (80 + 60 + 70 + 50) / 4 = 65 · Databases: only members with data, (60 + 90) / 2 = 75
        assertThat(explanation.competencyAverages())
                .containsEntry(PROGRAMMING, 65.0)
                .containsEntry(DATABASES, 75.0)
                .doesNotContainKey(DESIGN_AND_UX); // nobody has data
    }

    @Test
    @DisplayName("group score vs overall: shows that the groups are balanced")
    void groupScoreComparedWithTheOtherGroups() {
        MatchedGroup stronger = group(member(1L, 70), member(2L, 60), member(3L, 60), member(4L, 50));   // average 60
        MatchedGroup weaker = group(member(5L, 60), member(6L, 50), member(7L, 50), member(8L, 40));     // average 50

        List<GroupExplanation> explanations = explainer.explain(List.of(stronger, weaker), null);

        assertThat(explanations.get(0).groupScore()).isEqualTo(60.0);
        assertThat(explanations.get(1).groupScore()).isEqualTo(50.0);
        assertThat(explanations).allMatch(explanation -> explanation.overallScore() == 55.0);
        assertThat(explanations.get(0).difference()).isEqualTo(5.0);
        assertThat(explanations.get(1).difference()).isEqualTo(-5.0);
    }

    @Test
    @DisplayName("what each student brings: the strongest competency that matters for the project")
    void strengthsUseOnlyRelevantCompetencies() {
        MatchedGroup group = group(
                member(1L, 60, Map.of(DATABASES, 85.0, DESIGN_AND_UX, 95.0)),   // Design is higher but not in the project
                member(2L, 60, Map.of(PROGRAMMING, 78.0, DATABASES, 40.0)),
                member(3L, 60, Map.of(COMMUNICATION, 70.0, PROGRAMMING, 65.0)),
                member(4L, 60, Map.of(DATABASES, 50.0)));
        Map<Competency, Double> databasesProject = Map.of(DATABASES, 0.5, PROGRAMMING, 0.3, COMMUNICATION, 0.2);

        GroupExplanation explanation = explainer.explain(List.of(group), databasesProject).get(0);

        assertThat(explanation.strengths()).containsOnly(
                entry(1L, DATABASES), entry(2L, PROGRAMMING), entry(3L, COMMUNICATION), entry(4L, DATABASES));
    }

    @Test
    @DisplayName("without project weights, every competency can be a strength")
    void strengthsWithoutWeights() {
        MatchedGroup group = group(
                member(1L, 60, Map.of(DATABASES, 85.0, DESIGN_AND_UX, 95.0)),
                member(2L, 60), member(3L, 60), member(4L, 60));

        GroupExplanation explanation = explainer.explain(List.of(group), null).get(0);

        assertThat(explanation.strengths()).containsEntry(1L, DESIGN_AND_UX);
    }

    @Test
    @DisplayName("students without data are listed and have no strength")
    void studentsWithoutDataAreListed() {
        MatchedGroup group = group(
                member(1L, 70, Map.of(PROGRAMMING, 70.0)),
                member(2L, 60, Map.of(PROGRAMMING, 60.0)),
                new MatchedStudent(3L, Map.of(), 50.0, true),
                member(4L, 40, Map.of(PROGRAMMING, 40.0)));

        GroupExplanation explanation = explainer.explain(List.of(group), null).get(0);

        assertThat(explanation.studentsWithoutData()).containsExactly(3L);
        assertThat(explanation.strengths()).doesNotContainKey(3L);
    }

    @Test
    @DisplayName("missing important competencies from the matching are part of the explanation")
    void missingCompetenciesAreKept() {
        MatchedGroup group = new MatchedGroup(
                List.of(member(1L, 40), member(2L, 40), member(3L, 40), member(4L, 40)), Set.of(DATABASES));

        GroupExplanation explanation = explainer.explain(List.of(group), Map.of(DATABASES, 1.0)).get(0);

        assertThat(explanation.missingCompetencies()).containsExactly(DATABASES);
    }

    @Test
    @DisplayName("works with the real matching result: one explanation per group, in the same order")
    void explainsTheMatchingResult() {
        List<StudentScores> students = List.of(
                new StudentScores(1L, Map.of(PROGRAMMING, 90.0)), new StudentScores(2L, Map.of(PROGRAMMING, 80.0)),
                new StudentScores(3L, Map.of(PROGRAMMING, 70.0)), new StudentScores(4L, Map.of(PROGRAMMING, 60.0)),
                new StudentScores(5L, Map.of(PROGRAMMING, 50.0)), new StudentScores(6L, Map.of(PROGRAMMING, 40.0)),
                new StudentScores(7L, Map.of(PROGRAMMING, 30.0)), new StudentScores(8L, Map.of(PROGRAMMING, 20.0)));
        Map<Competency, Double> weights = Map.of(PROGRAMMING, 1.0);
        List<MatchedGroup> groups = new CompetencyMatchingStrategy().formGroups(students, weights);

        List<GroupExplanation> explanations = explainer.explain(groups, weights);

        // snake: G1 = 90, 60, 50, 20 (average 55) · G2 = 80, 70, 40, 30 (average 55)
        assertThat(explanations).hasSize(2);
        assertThat(explanations).allMatch(explanation -> explanation.difference() == 0.0);
    }

    @Test
    @DisplayName("no groups, no explanations")
    void noGroups() {
        assertThat(explainer.explain(List.of(), null)).isEmpty();
    }

    // ---------- helpers ----------

    private static MatchedStudent member(long id, double weightedScore) {
        return member(id, weightedScore, Map.of(PROGRAMMING, weightedScore));
    }

    private static MatchedStudent member(long id, double weightedScore, Map<Competency, Double> scores) {
        return new MatchedStudent(id, scores, weightedScore, false);
    }

    private static MatchedGroup group(MatchedStudent... members) {
        return new MatchedGroup(List.of(members), Set.of());
    }
}