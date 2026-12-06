package com.qs.groupmatcher.model;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Entity
@Table(name = "group_generation")
public class GroupGeneration {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @Column(name = "generated_at", nullable = false, updatable = false)
    private Instant generatedAt;

    @OneToMany(mappedBy = "generation", cascade = CascadeType.ALL)
    @OrderBy("number ASC")
    private List<ProjectGroup> groups = new ArrayList<>();

    protected GroupGeneration() {
    }

    public GroupGeneration(Project project) {
        this.project = project;
        this.generatedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
    }

    public void addGroup(List<User> members, String snapshot) {
        groups.add(new ProjectGroup(this, groups.size() + 1, members, snapshot));
    }

    public Long getId() { return id; }

    public Project getProject() { return project; }

    public Instant getGeneratedAt() { return generatedAt; }

    public List<ProjectGroup> getGroups() { return Collections.unmodifiableList(groups); }
}
