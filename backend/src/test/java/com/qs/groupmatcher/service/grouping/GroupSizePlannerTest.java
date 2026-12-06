package com.qs.groupmatcher.service.grouping;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.qs.groupmatcher.exception.BusinessRuleException;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class GroupSizePlannerTest {

    private final GroupSizePlanner planner = new GroupSizePlanner();

    @ParameterizedTest(name = "{0} students -> {1}")
    @CsvSource(delimiter = ';', value = {
        "4;  4",
        "5;  5",
        "8;  4,4",
        "9;  5,4",
        "10; 5,5",
        "12; 4,4,4",
        "13; 5,4,4",
        "20; 5,5,5,5",
        "23; 5,5,5,4,4",
        "25; 5,5,5,5,5"
    })
    @DisplayName("splits the students into groups of 4 or 5")
    void splitsIntoGroupsOfFourOrFive(int students, String expectedSizes) {
        List<Integer> expected = Arrays.stream(expectedSizes.split(","))
                .map(String::trim).map(Integer::valueOf).toList();

        assertThat(planner.plan(students)).isEqualTo(expected);
    }

    @Test
    @DisplayName("23 students: 5+5+5+5+3 is avoided (example from the Sprint 3 brief)")
    void avoidsAGroupOfThreeWithTwentyThreeStudents() {
        assertThat(planner.plan(23))
                .containsExactly(5, 5, 5, 4, 4)
                .doesNotContain(3);
    }

    @ParameterizedTest(name = "{0} students")
    @ValueSource(ints = {8, 9, 14, 17, 23, 31, 47, 100})
    @DisplayName("every student gets a place and every group has 4 or 5 students")
    void everyStudentPlacedAndEveryGroupValid(int students) {
        List<Integer> sizes = planner.plan(students);

        assertThat(sizes.stream().mapToInt(Integer::intValue).sum()).isEqualTo(students);
        assertThat(sizes).allMatch(size -> size == 4 || size == 5);
    }

    @ParameterizedTest(name = "{0} students cannot be split")
    @ValueSource(ints = {6, 7, 11})
    @DisplayName("impossible counts are rejected with a clear message")
    void impossibleCountsAreRejected(int students) {
        assertThatThrownBy(() -> planner.plan(students))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("cannot be split into groups of 4 or 5");
    }

    @ParameterizedTest(name = "{0} students")
    @ValueSource(ints = {-1, 0, 1, 2, 3})
    @DisplayName("fewer than 4 students cannot form a group")
    void tooFewStudentsAreRejected(int students) {
        assertThatThrownBy(() -> planner.plan(students))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("At least 4 students");
    }
}