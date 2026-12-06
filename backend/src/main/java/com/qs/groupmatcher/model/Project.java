package com.qs.groupmatcher.model;

import com.qs.groupmatcher.service.profile.Competency;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Column;
import jakarta.persistence.EnumType;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.MapKeyEnumerated;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.hibernate.annotations.MapKeyJdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "project")
public class Project {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(length = 2000)
    private String description;

    @Column(name = "group_size", nullable = false)
    private int groupSize;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teacher_id", nullable = false)
    private User teacher;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @ManyToMany
    @JoinTable(name = "project_student", joinColumns = @JoinColumn(name = "project_id"),
            inverseJoinColumns = @JoinColumn(name = "student_id"))
    @OrderBy("id ASC")
    private List<User> students = new ArrayList<>();

    @OneToMany(mappedBy = "project")
    @OrderBy("id DESC")
    private List<GroupGeneration> generations = new ArrayList<>();

    @ElementCollection
    @CollectionTable(name = "project_competency_weight", joinColumns = @JoinColumn(name = "project_id"))
    @MapKeyColumn(name = "competency", length = 40)
    @MapKeyEnumerated(EnumType.STRING)
    @MapKeyJdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "weight", nullable = false)
    private Map<Competency, Double> competencyWeights = new EnumMap<>(Competency.class);

    public void setCompetencyWeights(Map<Competency, Double> weights) {
        competencyWeights.clear();
        competencyWeights.putAll(weights);
    }

    public Map<Competency, Double> getCompetencyWeights() {
        return Collections.unmodifiableMap(competencyWeights);
    }

    protected Project() {
        // for JPA
    }

    public Project(String name, String description, int groupSize, User teacher) {
        this.name = name;
        this.description = description;
        this.groupSize = groupSize;
        this.teacher = teacher;
    }

    public void selectStudents(List<User> selected) {
        students.clear();
        students.addAll(selected);
    }

    public List<User> getStudents() {
        return Collections.unmodifiableList(students);
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getDescription() {
        return description;
    }

    public int getGroupSize() {
        return groupSize;
    }

    public User getTeacher() {
        return teacher;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public List<ProjectGroup> getGroups() {
        return generations.isEmpty() ? List.of() : generations.getFirst().getGroups();
    }
}
