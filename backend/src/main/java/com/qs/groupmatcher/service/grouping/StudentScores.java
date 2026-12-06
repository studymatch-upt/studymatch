package com.qs.groupmatcher.service.grouping;

import com.qs.groupmatcher.service.profile.Competency;
import java.util.EnumMap;
import java.util.Map;
import java.util.Objects;

/**
 * Input of the matching strategy: one eligible student and the scores of their profile (Sprint 2)
 *
 * @param studentId the student
 * @param scores    score 0-100 per competency; a missing competency is unknown (no questionnaire and no grades)
 */
public record StudentScores(Long studentId, Map<Competency, Double> scores) {

    public StudentScores {
        Objects.requireNonNull(studentId, "studentId must not be null");
        scores = scores == null || scores.isEmpty() ? Map.of() : Map.copyOf(new EnumMap<>(scores));
    }

    /** True when nothing is known about the student: no questionnaire and no grades */
    public boolean withoutData() {
        return scores.isEmpty();
    }
}