package com.qs.groupmatcher.dto;

import com.qs.groupmatcher.model.Project;
import com.qs.groupmatcher.service.ProjectWeights;
import com.qs.groupmatcher.service.profile.Competency;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public record ProjectDetailResponse(
        Long id,
        String name,
        String description,
        int groupSize,
        UserResponse teacher,
        Instant createdAt,
        List<GroupResponse> groups,
        Map<Competency, Double> competencyWeights,
        List<UserResponse> students) {

    public static ProjectDetailResponse from(Project project) {
        return new ProjectDetailResponse(
                project.getId(),
                project.getName(),
                project.getDescription(),
                project.getGroupSize(),
                UserResponse.from(project.getTeacher()),
                project.getCreatedAt(),
                project.getGroups().stream().map(GroupResponse::from).toList(),
                ProjectWeights.effective(project.getCompetencyWeights()),
                project.getStudents().stream().map(UserResponse::from).toList());
    }
}
