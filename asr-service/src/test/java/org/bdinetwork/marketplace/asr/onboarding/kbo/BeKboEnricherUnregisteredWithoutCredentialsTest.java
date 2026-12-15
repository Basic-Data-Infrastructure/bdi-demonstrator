package org.bdinetwork.marketplace.asr.onboarding.kbo;

import java.util.List;

import jakarta.inject.Inject;

import org.bdinetwork.asr.onboarding.EnrichmentStep;
import org.bdinetwork.demonstrator.asr.onboarding.ConditionalEnricherGatesOffProfile;
import org.bdinetwork.demonstrator.asr.onboarding.be.DemonstratorBeReviewEnricher;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

import io.quarkus.arc.All;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;

/// The credential-absent half of the COMP-194 conditional-registration proof (reshaped by ADR-00030, step-owned by
/// COMP-308; [ConditionalEnricherGatesOffProfile] pins `cbe.kbodata.token` empty — `%test` alone is not enough, a local
/// `.env` with a real CBE token leaks into test mode): the *paid* [BeKboEnricher] step bean is inactive, so the
/// assembled [DemonstratorBeReviewEnricher] composes no KBO step (its [DemonstratorBeReviewEnricher#steps] omits it) and
/// a Belgian review-start run reports nothing-to-run for the register poll instead of firing a doomed paid CBE call.
/// With GLEIF also gated off, the only composed review step is the keyless VIES oracle. The credentials-configured half
/// lives in [BeKboEnricherRegistrationTest].
@QuarkusTest
@TestProfile(ConditionalEnricherGatesOffProfile.class)
class BeKboEnricherUnregisteredWithoutCredentialsTest {

    @Inject
    @All
    List<EnrichmentStep<?>> steps;

    @Inject
    DemonstratorBeReviewEnricher beReview;

    @Test
    void noCbeCredentials_paidRegisterStepAbsentFromDiscoveredSteps() {
        assertThat(steps).noneMatch(BeKboEnricher.class::isInstance);
    }

    @Test
    void noCbeCredentials_assembledReviewEnricherComposesNoKboStep() {
        assertThat(beReview.steps()).as("with the paid CBE bean inactive, the BE review enricher composes no KBO step")
                .noneMatch(BeKboEnricher.class::isInstance);
    }
}
