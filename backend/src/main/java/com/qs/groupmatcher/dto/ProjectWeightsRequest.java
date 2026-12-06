package com.qs.groupmatcher.dto;

import com.qs.groupmatcher.service.profile.Competency;
import java.util.Map;

public record ProjectWeightsRequest(Map<Competency, Double> competencyWeights) {
}
