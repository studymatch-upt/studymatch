package com.qs.groupmatcher.service.grouping;

import com.qs.groupmatcher.exception.BusinessRuleException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Decides how many groups to form and how big each one is (Sprint 3, rule 3.1).
 *
 * <p>Groups contain 4 or 5 students whenever mathematically possible. We use as few groups as
 * possible (each group of 5 saves a group), so the plan is:
 * <pre>
 *   groups       = ceil(students / 5)
 *   groups of 5  = students - 4 * groups
 *   the rest     = groups of 4
 * </pre>
 * Example: 23 students → 5 groups → 5, 5, 5, 4, 4.
 *
 * <p>Some counts cannot be split into groups of 4 and 5 only (1, 2, 3, 6, 7 and 11). They are
 * rejected with a clear message instead of creating a group of another size.
 */
public class GroupSizePlanner {

    public static final int MIN_GROUP_SIZE = 4;
    public static final int MAX_GROUP_SIZE = 5;

    /**
     * @param students number of eligible students
     * @return the size of each group, largest first; the sizes add up to {@code students}
     * @throws BusinessRuleException if the students cannot be split into groups of 4 and 5
     */
    public List<Integer> plan(int students) {
        if (students < MIN_GROUP_SIZE) {
            throw new BusinessRuleException(
                    "At least " + MIN_GROUP_SIZE + " students are needed to form a group, but " + students + " were given");
        }
        int groups = (students + MAX_GROUP_SIZE - 1) / MAX_GROUP_SIZE;
        int groupsOfFive = students - MIN_GROUP_SIZE * groups;
        if (groupsOfFive < 0) {
            throw new BusinessRuleException(
                    students + " students cannot be split into groups of 4 or 5 students");
        }

        List<Integer> sizes = new ArrayList<>(groups);
        sizes.addAll(Collections.nCopies(groupsOfFive, MAX_GROUP_SIZE));
        sizes.addAll(Collections.nCopies(groups - groupsOfFive, MIN_GROUP_SIZE));
        return sizes;
    }
}