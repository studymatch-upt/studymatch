package com.qs.groupmatcher.service.grouping;

import com.qs.groupmatcher.service.profile.Competency;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Explain why the grouups are made this way
 * Why the students of one group were put together (Sprint 3, section 4)
 *
 * @param competencyAverages  average of each competency among the members (only members with data for it)
 * @param groupScore          average S of the members - the overall level of this group
 * @param overallScore        average of the group scores of all groups in the same generation
 * @param difference          groupScore - overallScore: close to 0 means the group is balanced with the others
 * @param strengths           strongest relevant competency of each member, by student id ("what they bring")
 * @param missingCompetencies important competencies with nobody strong in this group
 * @param studentsWithoutData members placed without any data (estimated placement)
 */
public record GroupExplanation(
        Map<Competency, Double> competencyAverages,
        double groupScore,
        double overallScore,
        double difference,
        Map<Long, Competency> strengths,
        Set<Competency> missingCompetencies,
        List<Long> studentsWithoutData) {

    public GroupExplanation {
        competencyAverages = Map.copyOf(competencyAverages);
        strengths = Map.copyOf(strengths);
        missingCompetencies = Set.copyOf(missingCompetencies);
        studentsWithoutData = List.copyOf(studentsWithoutData);
    }
}