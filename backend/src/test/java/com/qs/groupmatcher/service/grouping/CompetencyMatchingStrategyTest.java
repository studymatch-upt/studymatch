package com.qs.groupmatcher.service.grouping;

import static com.qs.groupmatcher.service.profile.Competency.COMMUNICATION;
import static com.qs.groupmatcher.service.profile.Competency.DATABASES;
import static com.qs.groupmatcher.service.profile.Competency.PROGRAMMING;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import com.qs.groupmatcher.exception.BusinessRuleException;
import com.qs.groupmatcher.service.profile.Competency;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.LongStream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class CompetencyMatchingStrategyTest {

    private static final Map<Competency, Double> ONLY_PROGRAMMING = Map.of(PROGRAMMING, 1.0);

    private final CompetencyMatchingStrategy strategy = new CompetencyMatchingStrategy();

    // ---------- weighted score (S) ----------

    @Test
    @DisplayName("S is the profile weighted by the project weights")
    void weightedScoreUsesProjectWeights() {
        Map<Competency, Double> rui = Map.of(DATABASES, 80.0, PROGRAMMING, 60.0, COMMUNICATION, 40.0);
        Map<Competency, Double> databasesProject = Map.of(DATABASES, 0.5, PROGRAMMING, 0.3, COMMUNICATION, 0.2);

        // 0.5 × 80 + 0.3 × 60 + 0.2 × 40 = 66
        assertThat(CompetencyMatchingStrategy.weightedScore(rui, databasesProject)).isCloseTo(66.0, within(0.01));
    }

    @Test
    @DisplayName("an unknown competency counts as 50 (neutral) in S")
    void unknownCompetencyCountsAsNeutral() {
        Map<Competency, Double> onlyProgramming = Map.of(PROGRAMMING, 80.0);
        Map<Competency, Double> weights = Map.of(DATABASES, 0.5, PROGRAMMING, 0.5);

        // 0.5 × 50 (unknown) + 0.5 × 80 = 65
        assertThat(CompetencyMatchingStrategy.weightedScore(onlyProgramming, weights)).isCloseTo(65.0, within(0.01));
    }

    @Test
    @DisplayName("without project weights, every competency counts the same")
    void noWeightsMeansEqualWeights() {
        List<StudentScores> students = studentsWithProgramming(80, 10, 10, 10);

        MatchedStudent best = strategy.formGroups(students, null).get(0).members().get(0);

        // (80 + 5 unknown × 50) / 6 = 55
        assertThat(best.weightedScore()).isCloseTo(55.0, within(0.01));
    }

    @Test
    @DisplayName("the same students are ranked differently in different projects")
    void projectWeightsChangeTheRanking() {
        List<StudentScores> students = List.of(
                new StudentScores(1L, Map.of(DATABASES, 90.0, PROGRAMMING, 40.0)),
                new StudentScores(2L, Map.of(DATABASES, 40.0, PROGRAMMING, 90.0)),
                new StudentScores(3L, Map.of(DATABASES, 10.0, PROGRAMMING, 10.0)),
                new StudentScores(4L, Map.of(DATABASES, 10.0, PROGRAMMING, 10.0)));

        Long bestForDatabases = strategy.formGroups(students, Map.of(DATABASES, 1.0)).get(0).members().get(0).studentId();
        Long bestForProgramming = strategy.formGroups(students, ONLY_PROGRAMMING).get(0).members().get(0).studentId();

        assertThat(bestForDatabases).isEqualTo(1L);
        assertThat(bestForProgramming).isEqualTo(2L);
    }

    // ---------- snake distribution and group rules ----------

    @Test
    @DisplayName("snake distribution: 8 students (1 best ... 8 weakest) in 2 groups")
    void snakeDistributionWithEightStudents() {
        List<MatchedGroup> groups = strategy.formGroups(studentsWithProgramming(90, 80, 70, 60, 50, 40, 30, 20), ONLY_PROGRAMMING);

        // round 1 → G1, G2 · round 2 ← G2, G1 · round 3 → G1, G2 · round 4 ← G2, G1
        assertThat(ids(groups.get(0))).containsExactly(1L, 4L, 5L, 8L);
        assertThat(ids(groups.get(1))).containsExactly(2L, 3L, 6L, 7L);
    }

    @Test
    @DisplayName("9 students: the extra student goes to the next group in the snake (5 + 4)")
    void snakeDistributionWithNineStudents() {
        List<MatchedGroup> groups = strategy.formGroups(
                studentsWithProgramming(90, 80, 70, 60, 50, 40, 30, 20, 10), ONLY_PROGRAMMING);

        assertThat(ids(groups.get(0))).containsExactly(1L, 4L, 5L, 8L, 9L);
        assertThat(ids(groups.get(1))).containsExactly(2L, 3L, 6L, 7L);
    }

    @Test
    @DisplayName("23 students: every student placed exactly once, in groups of 4 or 5")
    void everyStudentPlacedOnce() {
        List<StudentScores> students = new ArrayList<>();
        for (long id = 1; id <= 23; id++) {
            students.add(new StudentScores(id, Map.of(PROGRAMMING, (double) (id * 37 % 100))));
        }

        List<MatchedGroup> groups = strategy.formGroups(students, ONLY_PROGRAMMING);

        List<Long> placed = groups.stream().flatMap(group -> ids(group).stream()).toList();
        assertThat(placed).hasSize(23).doesNotHaveDuplicates()
                .containsExactlyInAnyOrderElementsOf(LongStream.rangeClosed(1, 23).boxed().toList());
        assertThat(groups.stream().map(group -> group.members().size()).toList()).containsExactly(5, 5, 5, 4, 4);
    }

    @Test
    @DisplayName("groups are balanced: the average S of the groups is close")
    void groupsAreBalanced() {
        double[] scores = new double[20];
        for (int i = 0; i < 20; i++) {
            scores[i] = 95 - 5 * i; // 95, 90, ..., 0
        }

        List<MatchedGroup> groups = strategy.formGroups(studentsWithProgramming(scores), ONLY_PROGRAMMING);

        List<Double> averages = groups.stream().map(CompetencyMatchingStrategyTest::averageScore).toList();
        double spread = averages.stream().mapToDouble(Double::doubleValue).max().orElseThrow()
                - averages.stream().mapToDouble(Double::doubleValue).min().orElseThrow();
        // dealing the ranked list in order (1-5, 6-10...) would give a spread of 75
        assertThat(spread).isLessThanOrEqualTo(5.0);
    }

    @Test
    @DisplayName("students with the same S are placed in a fixed order (by id)")
    void tiesAreDeterministic() {
        List<StudentScores> students = new ArrayList<>();
        for (long id = 8; id >= 1; id--) {
            students.add(new StudentScores(id, Map.of(PROGRAMMING, 50.0)));
        }

        List<MatchedGroup> groups = strategy.formGroups(students, ONLY_PROGRAMMING);

        assertThat(ids(groups.get(0))).containsExactly(1L, 4L, 5L, 8L);
        assertThat(ids(groups.get(1))).containsExactly(2L, 3L, 6L, 7L);
    }

    // ---------- cold start and missing data ----------

    @Test
    @DisplayName("a student without any data is still placed, with S = 50, and flagged")
    void studentWithoutDataIsPlacedAndFlagged() {
        List<StudentScores> students = new ArrayList<>(studentsWithProgramming(90, 80, 70, 60, 40, 30, 20));
        students.add(new StudentScores(99L, Map.of()));

        MatchedStudent withoutData = strategy.formGroups(students, ONLY_PROGRAMMING).stream()
                .flatMap(group -> group.members().stream())
                .filter(member -> member.studentId() == 99L)
                .findFirst().orElseThrow();

        assertThat(withoutData.weightedScore()).isEqualTo(50.0);
        assertThat(withoutData.withoutData()).isTrue();
    }

    @Test
    @DisplayName("cold start: a student with only some known competencies is matched normally")
    void coldStartStudentIsMatched() {
        List<StudentScores> students = new ArrayList<>(studentsWithProgramming(90, 80, 70));
        students.add(new StudentScores(10L, Map.of(COMMUNICATION, 75.0))); // questionnaire only, no programming data

        MatchedStudent coldStart = strategy.formGroups(students, ONLY_PROGRAMMING).get(0).members().stream()
                .filter(member -> member.studentId() == 10L)
                .findFirst().orElseThrow();

        assertThat(coldStart.weightedScore()).isEqualTo(50.0); // unknown programming → neutral
        assertThat(coldStart.withoutData()).isFalse();
    }

    // ---------- coverage check ----------

    @Test
    @DisplayName("coverage: a group with nobody strong in an important competency is reported")
    void missingImportantCompetencyIsReported() {
        List<StudentScores> students = new ArrayList<>();
        students.add(new StudentScores(1L, Map.of(DATABASES, 90.0)));
        for (long id = 2; id <= 8; id++) {
            students.add(new StudentScores(id, Map.of(DATABASES, 30.0)));
        }

        List<MatchedGroup> groups = strategy.formGroups(students, Map.of(DATABASES, 1.0));

        assertThat(groups.get(0).missingCompetencies()).isEmpty();              // has student 1 (90)
        assertThat(groups.get(1).missingCompetencies()).containsExactly(DATABASES);
    }

    @Test
    @DisplayName("coverage: competencies with a small weight are not required")
    void smallWeightsAreNotImportant() {
        List<StudentScores> students = studentsWithProgramming(90, 80, 70, 60, 50, 40, 30, 20);

        // Communication is only 10% of the project: nobody is strong in it, but it is not reported
        List<MatchedGroup> groups = strategy.formGroups(students, Map.of(PROGRAMMING, 0.9, COMMUNICATION, 0.1));

        assertThat(groups).allMatch(group -> group.missingCompetencies().isEmpty());
    }

    // ---------- invalid input ----------

    @Test
    @DisplayName("the same student twice is rejected")
    void duplicatedStudentIsRejected() {
        List<StudentScores> students = List.of(
                new StudentScores(1L, Map.of()), new StudentScores(1L, Map.of()),
                new StudentScores(2L, Map.of()), new StudentScores(3L, Map.of()));

        assertThatThrownBy(() -> strategy.formGroups(students, null))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("Student 1 appears more than once");
    }

    @ParameterizedTest(name = "weight {0}")
    @ValueSource(doubles = {-0.1, 1.5})
    @DisplayName("weights outside 0-1 are rejected")
    void invalidWeightIsRejected(double weight) {
        assertThatThrownBy(() -> strategy.formGroups(studentsWithProgramming(1, 2, 3, 4), Map.of(PROGRAMMING, weight)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("must be between 0 and 1");
    }

    @Test
    @DisplayName("all weights 0 is rejected")
    void allWeightsZeroIsRejected() {
        assertThatThrownBy(() -> strategy.formGroups(studentsWithProgramming(1, 2, 3, 4), Map.of(PROGRAMMING, 0.0)))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("At least one competency");
    }

    @Test
    @DisplayName("an impossible number of students (7) is rejected")
    void impossibleNumberOfStudentsIsRejected() {
        assertThatThrownBy(() -> strategy.formGroups(studentsWithProgramming(1, 2, 3, 4, 5, 6, 7), ONLY_PROGRAMMING))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("cannot be split into groups of 4 or 5");
    }

    // ---------- helpers ----------

    /** Students with ids 1, 2, 3... and the given programming scores, in that order. */
    private static List<StudentScores> studentsWithProgramming(double... programmingScores) {
        List<StudentScores> students = new ArrayList<>();
        for (int i = 0; i < programmingScores.length; i++) {
            students.add(new StudentScores((long) (i + 1), Map.of(PROGRAMMING, programmingScores[i])));
        }
        return students;
    }

    private static List<Long> ids(MatchedGroup group) {
        return group.members().stream().map(MatchedStudent::studentId).toList();
    }

    private static double averageScore(MatchedGroup group) {
        return group.members().stream().mapToDouble(MatchedStudent::weightedScore).average().orElseThrow();
    }
}