package com.qs.groupmatcher.dto;

import com.qs.groupmatcher.service.grouping.GroupExplanation;
import com.qs.groupmatcher.service.profile.Competency;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public record GenerationResponse(Long id, Long projectId, Instant generatedAt, List<Group> groups) {

    public record Member(Long id, String name, Map<Competency, Double> scores) {
    }

    public record Group(Long id, int number, String name, List<Member> members, GroupExplanation explanation) {
    }
}
