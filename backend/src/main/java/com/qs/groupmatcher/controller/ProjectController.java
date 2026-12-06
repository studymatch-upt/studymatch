package com.qs.groupmatcher.controller;

import com.qs.groupmatcher.dto.CreateProjectRequest;
import com.qs.groupmatcher.dto.GenerationResponse;
import com.qs.groupmatcher.dto.GenerationSummaryResponse;
import com.qs.groupmatcher.dto.ProjectDetailResponse;
import com.qs.groupmatcher.dto.ProjectSummaryResponse;
import com.qs.groupmatcher.dto.ProjectWeightsRequest;
import com.qs.groupmatcher.service.GroupGenerationService;
import com.qs.groupmatcher.service.ProjectService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ProjectService projectService;
    private final GroupGenerationService generations;

    public ProjectController(ProjectService projectService, GroupGenerationService generations) {
        this.projectService = projectService;
        this.generations = generations;
    }

    @PostMapping
    public ResponseEntity<ProjectDetailResponse> create(@Valid @RequestBody CreateProjectRequest request) {
        ProjectDetailResponse created = projectService.createProject(request);
        return ResponseEntity.created(URI.create("/api/projects/" + created.id())).body(created);
    }

    @GetMapping
    public List<ProjectSummaryResponse> listForTeacher(@RequestParam Long teacherId) {
        return projectService.listProjectsForTeacher(teacherId);
    }

    @PutMapping("/{id}/weights")
    public ProjectDetailResponse updateWeights(@PathVariable Long id, @RequestBody ProjectWeightsRequest request) {
        return projectService.updateWeights(id, request.competencyWeights());
    }

    @PostMapping("/{id}/generations")
    public ResponseEntity<GenerationResponse> generate(@PathVariable Long id) {
        GenerationResponse created = generations.generate(id);
        return ResponseEntity.created(URI.create("/api/projects/" + id + "/generations/" + created.id())).body(created);
    }

    @GetMapping("/{id}/generations")
    public List<GenerationSummaryResponse> generations(@PathVariable Long id) {
        return generations.list(id);
    }

    @GetMapping("/{id}/generations/{generationId}")
    public GenerationResponse generation(@PathVariable Long id, @PathVariable Long generationId) {
        return generations.get(id, generationId);
    }

    @GetMapping("/{id}")
    public ProjectDetailResponse get(@PathVariable Long id) {
        return projectService.getProject(id);
    }
}
