package com.qs.groupmatcher.service.grouping;

import com.qs.groupmatcher.service.profile.Competency;
import java.util.Map;

/**
 * A student placed in a group by the matching strategy
 *
 * @param studentId     the student
 * @param scores        the profile scores used (unknown competencies are absent)
 * @param weightedScore S: how good the student is for this project, 0-100
 * @param withoutData   true when the student had no data at all and was placed with the neutral score (50)
 */
public record MatchedStudent(Long studentId, Map<Competency, Double> scores, double weightedScore, boolean withoutData) {
}