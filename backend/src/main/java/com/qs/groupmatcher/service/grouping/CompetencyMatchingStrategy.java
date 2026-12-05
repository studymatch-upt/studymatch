package com.qs.groupmatcher.service.grouping;

import com.qs.groupmatcher.exception.BusinessRuleException;
import com.qs.groupmatcher.service.profile.Competency;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Forms balanced groups from the student profiles (Sprint 3 matching strategy)
 *
 * <ol>
 *   <li><b>Weighted score (S)</b> - each student gets one score for this project: the average of their
 *       competency scores, weighted by the project's competency weights. An unknown competency counts as
 *       {@value #NEUTRAL_SCORE} (neutral); 
 * 
 * a student without any data is placed with S = 50 and flagged.</li>
 * 
 *   <li><b>Group sizes</b> - decided by {@link GroupSizePlanner} (groups of 4 or 5).</li>
 * 
 *   <li><b>Snake distribution</b> - students sorted by S are dealt forward and back (G1, G2, G3, G3, G2, G1...),
 *       so every group gets stronger and weaker students and the groups have a similar overall level.</li>
 * 
 *   <li><b>Coverage check</b> - for every important competency (weight &ge; 25% of the total), each group should
 *       have someone strong (score &ge; 60). Missing competencies are reported, not fixed automatically.</li>
 * </ol>
 *
 * 
 */
public class CompetencyMatchingStrategy {

    public static final double NEUTRAL_SCORE = 50.0;
    public static final double STRONG_SCORE = 60.0;
    public static final double IMPORTANT_WEIGHT_SHARE = 0.25;

    private final GroupSizePlanner sizePlanner;

    public CompetencyMatchingStrategy() {
        this(new GroupSizePlanner());
    }

    public CompetencyMatchingStrategy(GroupSizePlanner sizePlanner) {
        this.sizePlanner = Objects.requireNonNull(sizePlanner);
    }

    /**
     * @param students eligible students with their profile scores
     * @param weights  importance of each competency for the project; null or empty means all equally important
     * @return the groups, each with 4 or 5 students; every student appears exactly once
     * @throws BusinessRuleException if a student appears twice, the weights are invalid or the number of
     *                               students cannot be split into groups of 4 or 5
     */
    public List<MatchedGroup> formGroups(List<StudentScores> students, Map<Competency, Double> weights) {
        Objects.requireNonNull(students, "students must not be null");
        rejectDuplicates(students);
        Map<Competency, Double> projectWeights = validWeights(weights);

        List<Integer> sizes = sizePlanner.plan(students.size());

        List<MatchedStudent> ranked = students.stream()
                .map(student -> new MatchedStudent(student.studentId(), student.scores(),
                        weightedScore(student.scores(), projectWeights), student.withoutData()))
                .sorted(Comparator.comparingDouble(MatchedStudent::weightedScore).reversed()
                        .thenComparing(MatchedStudent::studentId))
                .toList();

        List<List<MatchedStudent>> groups = snakeDistribution(ranked, sizes);

        Set<Competency> important = importantCompetencies(projectWeights);
        return groups.stream()
                .map(members -> new MatchedGroup(members, missingCompetencies(members, important)))
                .toList();
    }

    /** S = Σ weight(c) × score(c) / Σ weight(c), with unknown competencies counted as 50. (IMPORTANT!) */
    static double weightedScore(Map<Competency, Double> scores, Map<Competency, Double> weights) {
        double weightedSum = 0;
        double totalWeight = 0;
        for (Map.Entry<Competency, Double> entry : weights.entrySet()) {
            double score = scores.getOrDefault(entry.getKey(), NEUTRAL_SCORE);
            weightedSum += entry.getValue() * score;
            totalWeight += entry.getValue();
        }
        return weightedSum / totalWeight;
    }

    /** Deals the ranked students forward and back across the groups, skipping groups that are already full. */
    static List<List<MatchedStudent>> snakeDistribution(List<MatchedStudent> ranked, List<Integer> sizes) {
        List<List<MatchedStudent>> groups = new ArrayList<>();
        sizes.forEach(size -> groups.add(new ArrayList<>(size)));

        int group = 0;
        int direction = 1;
        for (MatchedStudent student : ranked) {
            while (groups.get(group).size() == sizes.get(group)) {
                int[] next = step(group, direction, groups.size());
                group = next[0];
                direction = next[1];
            }
            groups.get(group).add(student);
            int[] next = step(group, direction, groups.size());
            group = next[0];
            direction = next[1];
        }
        return groups;
    }

    /** Moves to the next group - at either end the direction turns and the same group receives the next student. */
    private static int[] step(int group, int direction, int groupCount) {
        int next = group + direction;
        if (next < 0 || next >= groupCount) {
            return new int[] {group, -direction};
        }
        return new int[] {next, direction};
    }

    private static Set<Competency> importantCompetencies(Map<Competency, Double> weights) {
        double total = weights.values().stream().mapToDouble(Double::doubleValue).sum();
        Set<Competency> important = EnumSet.noneOf(Competency.class);
        weights.forEach((competency, weight) -> {
            if (weight / total >= IMPORTANT_WEIGHT_SHARE) {
                important.add(competency);
            }
        });
        return important;
    }

    private static Set<Competency> missingCompetencies(List<MatchedStudent> members, Set<Competency> important) {
        Set<Competency> missing = EnumSet.noneOf(Competency.class);
        for (Competency competency : important) {
            boolean someoneStrong = members.stream()
                    .anyMatch(member -> member.scores().getOrDefault(competency, 0.0) >= STRONG_SCORE);
            if (!someoneStrong) {
                missing.add(competency);
            }
        }
        return missing;
    }

    private static void rejectDuplicates(List<StudentScores> students) {
        Set<Long> seen = new HashSet<>();
        for (StudentScores student : students) {
            Objects.requireNonNull(student, "student must not be null");
            if (!seen.add(student.studentId())) {
                throw new BusinessRuleException("Student " + student.studentId() + " appears more than once");
            }
        }
    }

    private static Map<Competency, Double> validWeights(Map<Competency, Double> weights) {
        Map<Competency, Double> result = new EnumMap<>(Competency.class);
        if (weights == null || weights.isEmpty()) {
            for (Competency competency : Competency.values()) {
                result.put(competency, 1.0);
            }
            return result;
        }
        weights.forEach((competency, weight) -> {
            if (weight == null || weight < 0 || weight > 1) {
                throw new BusinessRuleException("The weight of " + competency + " must be between 0 and 1");
            }
            if (weight > 0) {
                result.put(competency, weight);
            }
        });
        if (result.isEmpty()) {
            throw new BusinessRuleException("At least one competency must have a weight greater than 0");
        }
        return result;
    }
}