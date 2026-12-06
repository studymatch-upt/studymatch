package com.qs.groupmatcher.dto;

import java.time.Instant;

public record GenerationSummaryResponse(Long id, Instant generatedAt, long groupCount) {
}
