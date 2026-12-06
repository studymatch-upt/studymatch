# Sprint 3 - Matching Strategy

This file explains how we form the groups automatically. The code is in `CompetencyMatchingStrategy` and `GroupSizePlanner` (in `service/grouping`). It's plain Java with no database, so we could test everything with JUnit.

## What we use from each student

We use the competency profile we built in Sprint 2: a score from 0 to 100 for each of the 6 competencies, calculated from the questionnaire and the grades. Students with no grades yet (cold start) just use the profile from the questionnaire, so they are matched like everyone else

## The score S

When the teacher creates a project, they choose how much each competency matters. For example, for a databases project: Databases 0.5, Programming 0.3, Communication 0.2

With those weights, each student gets one number for that project:

```
S = Σ weight(c) × score(c) / Σ weight(c)
```

Example: Rui has Databases 80, Programming 60 and Communication 40, so S = 0.5 × 80 + 0.3 × 60 + 0.2 × 40 = 66.

So the same student can be one of the best in one project and not in another. If the teacher doesn't choose weights, all competencies count the same.

## What we think a good group is

- It has 4 or 5 students. `GroupSizePlanner` decides the sizes: groups = ceil(n / 5), groups of 5 = n - 4 × groups, the rest have 4. For example, 23 students gives 5, 5, 5, 4, 4. If it's impossible (less than 4, or 6, 7 or 11 students) we return an error (422) instead of making a group of 3 or 6
- The groups are balanced, so one group doesn't get all the good students
- If a competency is important for the project (25% or more of the weights), each group should have someone good at it (60 or more)

## How we put it all together

1. We calculate S for every student.
2. We sort them from the highest S to the lowest. If two have the same S, we use the id, so the result is always the same.
3. We hand them out in a "snake": G1, G2, G3 and then back G3, G2, G1, and so on. This way, the group that got the best student in one round gets one of the weaker ones in the next round. If a group is already full we skip it
4. In the end we check each group and list the important competencies where nobody is good

Example with 8 students (1 is the best, 8 the weakest) and 2 groups:

```
round 1 ->  G1: 1   G2: 2
round 2 <-  G2: 3   G1: 4
round 3 ->  G1: 5   G2: 6
round 4 <-  G2: 7   G1: 8

G1 = 1, 4, 5, 8
G2 = 2, 3, 6, 7
```

We tested it with 20 students (S from 95 down to 0) and the group averages were at most 3 points apart. If we just split the list in order (1-5, 6-10...), the difference would be 75.

## Students with missing data

| Case | What we do | Why |
|---|---|---|
| Only the questionnaire (cold start) | Use the questionnaire profile | Sprint 2 already gives them a profile |
| A competency with no data | Counts as 50 | We don't know if they are good or bad at it, so we use the middle |
| No data at all | S = 50 and we mark them | Every student has to be in a group, and giving them 0 would treat them as the worst without any reason. The teacher can see their place is just an estimate |
| Same student twice | Error | A student can only be in one group |

## What we didn't do (yet)

- When a group is missing someone good at an important competency, we only show it, we don't swap students automatically. Swapping could mess up the balance from the snake, and we preferred something simpler that we could test properly. The teacher sees the warning and can change it by hand. Automatic swaps could be added later
- Groups of 4 don't get a student from the last round (the weakest ones), so their average can be a bit higher than the groups of 5

## Tests

`GroupSizePlannerTest` (27 runs) and `CompetencyMatchingStrategyTest` (18 runs). They cover the group sizes and impossible numbers, S with weights and unknown competencies, the snake order, balance, every student placed once, ties, cold start, students with no data, the coverage check, repeated students and invalid weights