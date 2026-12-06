package com.qs.groupmatcher.repository;

import com.qs.groupmatcher.dto.ProjectSummaryResponse;
import com.qs.groupmatcher.model.Project;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<Project, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Project p where p.id = :id")
    Optional<Project> findForUpdate(@Param("id") Long id);

    Optional<Project> findFirstByTeacherIdAndNameOrderByIdAsc(Long teacherId, String name);

    /** One query for the whole list instead of loading every group and member. */
    @Query("""
            select new com.qs.groupmatcher.dto.ProjectSummaryResponse(
                p.id, p.name, p.groupSize, (select count(g.id) from GroupGeneration gen join gen.groups g where gen.id =
                    (select max(latest.id) from GroupGeneration latest where latest.project = p)),
                (select count(s.id) from Project roster join roster.students s where roster = p), p.createdAt)
            from Project p
            where p.teacher.id = :teacherId
            order by p.createdAt desc
            """)
    List<ProjectSummaryResponse> findSummariesByTeacherId(@Param("teacherId") Long teacherId);
}
