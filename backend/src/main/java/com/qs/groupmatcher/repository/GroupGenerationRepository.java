package com.qs.groupmatcher.repository;

import com.qs.groupmatcher.dto.GenerationSummaryResponse;
import com.qs.groupmatcher.model.GroupGeneration;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface GroupGenerationRepository extends JpaRepository<GroupGeneration, Long> {

    Optional<GroupGeneration> findByIdAndProjectId(Long id, Long projectId);

    @Query("""
            select new com.qs.groupmatcher.dto.GenerationSummaryResponse(gen.id, gen.generatedAt, count(g.id))
            from GroupGeneration gen left join gen.groups g
            where gen.project.id = :projectId
            group by gen.id, gen.generatedAt
            order by gen.generatedAt desc, gen.id desc
            """)
    List<GenerationSummaryResponse> findSummaries(Long projectId);
}
