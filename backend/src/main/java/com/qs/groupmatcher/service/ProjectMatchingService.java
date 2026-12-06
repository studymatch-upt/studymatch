package com.qs.groupmatcher.service;

import com.qs.groupmatcher.model.Project;
import com.qs.groupmatcher.service.grouping.CompetencyMatchingStrategy;
import com.qs.groupmatcher.service.grouping.MatchedGroup;
import com.qs.groupmatcher.service.grouping.StudentScores;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class ProjectMatchingService {

    private final CompetencyMatchingStrategy strategy = new CompetencyMatchingStrategy();

    public List<MatchedGroup> match(Project project, List<StudentScores> students) {
        return strategy.formGroups(students, ProjectWeights.effective(project.getCompetencyWeights()));
    }
}
