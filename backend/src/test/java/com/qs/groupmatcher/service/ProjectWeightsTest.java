package com.qs.groupmatcher.service;

import com.qs.groupmatcher.exception.BusinessRuleException;
import com.qs.groupmatcher.service.profile.Competency;
import java.util.Map;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProjectWeightsTest {

    @Test
    void suppliesEqualDefaultsAndAcceptsPartialWeights() {
        assertThat(ProjectWeights.validate(null)).hasSize(6).allSatisfy((key, weight) ->
                assertThat(weight).isEqualTo(1.0));
        var weights = Map.of(Competency.DATABASES, 0.5, Competency.PROGRAMMING, 0.3);
        assertThat(ProjectWeights.validate(weights)).isEqualTo(weights);
    }

    @Test
    void rejectsEmptyZeroOutOfRangeAndNonFiniteWeights() {
        assertThatThrownBy(() -> ProjectWeights.validate(Map.of())).isInstanceOf(BusinessRuleException.class);
        for (double invalid : new double[] {0, -0.1, 1.01, Double.NaN, Double.POSITIVE_INFINITY}) {
            assertThatThrownBy(() -> ProjectWeights.validate(Map.of(Competency.DATABASES, invalid)))
                    .isInstanceOf(BusinessRuleException.class);
        }
    }
}
