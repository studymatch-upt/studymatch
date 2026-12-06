package com.qs.groupmatcher.service;

import com.qs.groupmatcher.exception.BusinessRuleException;
import com.qs.groupmatcher.service.profile.Competency;
import java.util.EnumMap;
import java.util.Map;

public final class ProjectWeights {

    private ProjectWeights() {
    }

    public static Map<Competency, Double> validate(Map<Competency, Double> weights) {
        if (weights == null) {
            return effective(Map.of());
        }
        Map<Competency, Double> result = new EnumMap<>(Competency.class);
        weights.forEach((competency, weight) -> {
            if (competency == null || weight == null || !Double.isFinite(weight) || weight < 0 || weight > 1) {
                throw new BusinessRuleException("The weight of " + competency + " must be between 0 and 1");
            }
            result.put(competency, weight);
        });
        if (result.values().stream().noneMatch(weight -> weight > 0)) {
            throw new BusinessRuleException("At least one competency must have a weight greater than 0");
        }
        return result;
    }

    public static Map<Competency, Double> effective(Map<Competency, Double> stored) {
        if (!stored.isEmpty()) {
            return Map.copyOf(stored);
        }
        Map<Competency, Double> defaults = new EnumMap<>(Competency.class);
        for (Competency competency : Competency.values()) {
            defaults.put(competency, 1.0);
        }
        return defaults;
    }
}
