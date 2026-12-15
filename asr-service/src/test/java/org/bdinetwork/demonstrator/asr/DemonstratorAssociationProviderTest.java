package org.bdinetwork.demonstrator.asr;

import jakarta.inject.Inject;

import org.bdinetwork.asr.common.AssociationProvider;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

import io.quarkus.test.junit.QuarkusTest;

/// Pins the association identity supplied by the CTN application assembly.
@QuarkusTest
class DemonstratorAssociationProviderTest {

    @Inject
    AssociationProvider associationProvider;

    @Test
    void associationProvider_usesDemonstratorIdentity() {
        assertThat(associationProvider).isInstanceOf(DemonstratorAssociationProvider.class);
        assertThat(associationProvider.getLegalName()).isEqualTo("CTN i.o.");
        assertThat(associationProvider.getFriendlyName()).isEqualTo("BDI Demonstrator Association");
    }
}
