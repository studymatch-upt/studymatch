package com.qs.groupmatcher.service.grouping;

import com.qs.groupmatcher.service.profile.Competency;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.OptionalDouble;
import java.util.Set;

/**
 * Explains the groups produced by {@link CompetencyMatchingStrategy}: what each group is good at, whether it is
 * balanced with the others and what each student brings. Pure Java, unit tested.
 */
public class GroupExplainer {

    /**
     * @param groups  the groups of one generation, as returned by the matching strategy
     * @param weights the project's competency weights; null or empty means every competency is relevant
     * @return one explanation per group, in the same order
     */
    public List<GroupExplanation> explain(List<MatchedGroup> groups, Map<Competency, Double> weights) {
        Objects.requireNonNull(groups, "groups must not be null");
        Set<Competency> relevant = relevantCompetencies(weights);

        List<Double> groupScores = groups.stream().map(GroupExplainer::groupScore).toList();
        double overallScore = round(groupScores.stream().mapToDouble(Double::doubleValue).average().orElse(0));

        List<GroupExplanation> explanations = new ArrayList<>();
        for (int i = 0; i < groups.size(); i++) {
            MatchedGroup group = groups.get(i);
            double groupScore = round(groupScores.get(i));
            explanations.add(new GroupExplanation(
                    competencyAverages(group.members()),
                    groupScore,
                    overallScore,
                    round(groupScore - overallScore),
                    strengths(group.members(), relevant),
                    group.missingCompetencies(),
                    group.members().stream().filter(MatchedStudent::withoutData).map(MatchedStudent::studentId).toList()));
        }
        return explanations;
    }

    /** Average of each competency among the members that have a score for it */
    static Map<Competency, Double> competencyAverages(List<MatchedStudent> members) {
        Map<Competency, Double> averages = new EnumMap<>(Competency.class);
        for (Competency competency : Competency.values()) {
            OptionalDouble average = members.stream()
                    .filter(member -> member.scores().containsKey(competency))
                    .mapToDouble(member -> member.scores().get(competency))
                    .average();
            average.ifPresent(value -> averages.put(competency, round(value)));
        }
        return averages;
    }

    /** Strongest relevant competency of each member; members without data for those competencies are left out */
    static Map<Long, Competency> strengths(List<MatchedStudent> members, Set<Competency> relevant) {
        Map<Long, Competency> strengths = new LinkedHashMap<>();
        for (MatchedStudent member : members) {
            Competency best = null;
            double bestScore = -1;
            for (Competency competency : relevant) {
                Double score = member.scores().get(competency);
                if (score != null && score > bestScore) {
                    best = competency;
                    bestScore = score;
                }
            }
            if (best != null) {
                strengths.put(member.studentId(), best);
            }
        }
        return strengths;
    }

    private static double groupScore(MatchedGroup group) {
        return group.members().stream().mapToDouble(MatchedStudent::weightedScore).average().orElse(0);
    }

    private static Set<Competency> relevantCompetencies(Map<Competency, Double> weights) {
        if (weights == null || weights.isEmpty()) {
            return EnumSet.allOf(Competency.class);
        }
        Set<Competency> relevant = EnumSet.noneOf(Competency.class);
        weights.forEach((competency, weight) -> {
            if (weight != null && weight > 0) {
                relevant.add(competency);
            }
        });
        return relevant;
    }

    /** One decimal place, enough to show to the teacher */
    private static double round(double value) {
        return Math.round(value * 10) / 10.0;
    }
}