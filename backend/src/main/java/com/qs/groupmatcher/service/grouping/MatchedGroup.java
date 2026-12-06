package com.qs.groupmatcher.service.grouping;

import com.qs.groupmatcher.service.profile.Competency;
import java.util.List;
import java.util.Set;

/**
 * One group produced by the matching strategy
 *
 * @param members             the students of the group (4 or 5)
 * @param missingCompetencies important competencies of the project with nobody strong (score >= 60) in this group
 */
public record MatchedGroup(List<MatchedStudent> members, Set<Competency> missingCompetencies) {

    public MatchedGroup {
        members = List.copyOf(members);
        missingCompetencies = Set.copyOf(missingCompetencies);
    }
}