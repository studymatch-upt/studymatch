package com.qs.groupmatcher.service;

import com.qs.groupmatcher.dto.GenerationResponse;
import com.qs.groupmatcher.dto.GenerationSummaryResponse;
import com.qs.groupmatcher.exception.ResourceNotFoundException;
import com.qs.groupmatcher.model.GroupGeneration;
import com.qs.groupmatcher.model.Project;
import com.qs.groupmatcher.model.ProjectGroup;
import com.qs.groupmatcher.model.User;
import com.qs.groupmatcher.repository.GroupGenerationRepository;
import com.qs.groupmatcher.repository.ProjectRepository;
import com.qs.groupmatcher.service.grouping.CompetencyMatchingStrategy;
import com.qs.groupmatcher.service.grouping.GroupExplainer;
import com.qs.groupmatcher.service.grouping.GroupExplanation;
import com.qs.groupmatcher.service.grouping.StudentScores;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
@Transactional(readOnly = true)
public class GroupGenerationService {

    private record GroupSnapshot(List<GenerationResponse.Member> members, GroupExplanation explanation) {
    }

    private final ProjectRepository projects;
    private final GroupGenerationRepository generations;
    private final StudentProfileService profiles;
    private final ObjectMapper json;
    private final CompetencyMatchingStrategy matching = new CompetencyMatchingStrategy();
    private final GroupExplainer explainer = new GroupExplainer();

    public GroupGenerationService(ProjectRepository projects, GroupGenerationRepository generations,
                                  StudentProfileService profiles, ObjectMapper json) {
        this.projects = projects;
        this.generations = generations;
        this.profiles = profiles;
        this.json = json;
    }

    @Transactional
    public GenerationResponse generate(Long projectId) {
        Project project = projects.findForUpdate(projectId)
                .orElseThrow(() -> new ResourceNotFoundException("Project", projectId));
        var weights = ProjectWeights.effective(project.getCompetencyWeights());
        var students = project.getStudents().stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));
        var scores = project.getStudents().stream()
                .map(student -> new StudentScores(student.getId(), profiles.profileOf(student.getId()).scores()))
                .toList();
        var matched = matching.formGroups(scores, weights);
        var explanations = explainer.explain(matched, weights);
        var generation = new GroupGeneration(project);
        for (int i = 0; i < matched.size(); i++) {
            var members = matched.get(i).members();
            var snapshot = new GroupSnapshot(members.stream()
                    .map(member -> new GenerationResponse.Member(member.studentId(),
                            students.get(member.studentId()).getName(), member.scores()))
                    .toList(), explanations.get(i));
            generation.addGroup(members.stream().map(member -> students.get(member.studentId())).toList(),
                    json.writeValueAsString(snapshot));
        }
        return response(generations.save(generation));
    }

    public List<GenerationSummaryResponse> list(Long projectId) {
        if (!projects.existsById(projectId)) {
            throw new ResourceNotFoundException("Project", projectId);
        }
        return generations.findSummaries(projectId);
    }

    public GenerationResponse get(Long projectId, Long generationId) {
        return generations.findByIdAndProjectId(generationId, projectId)
                .map(this::response)
                .orElseThrow(() -> new ResourceNotFoundException("Generation", generationId));
    }

    private GenerationResponse response(GroupGeneration generation) {
        return new GenerationResponse(generation.getId(), generation.getProject().getId(),
                generation.getGeneratedAt(), generation.getGroups().stream().map(this::groupResponse).toList());
    }

    private GenerationResponse.Group groupResponse(ProjectGroup group) {
        GroupSnapshot snapshot;
        if (group.getResultSnapshot() == null) {
            // Legacy groups predate the matching explanation and profile snapshot.
            var members = group.getMembers().stream()
                    .map(user -> new GenerationResponse.Member(user.getId(), user.getName(), Map.of())).toList();
            snapshot = new GroupSnapshot(members, null);
        } else {
            snapshot = json.readValue(group.getResultSnapshot(), GroupSnapshot.class);
        }
        return new GenerationResponse.Group(group.getId(), group.getNumber(), group.getDisplayName(),
                snapshot.members(), snapshot.explanation());
    }
}
