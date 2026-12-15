package org.bdinetwork.demonstrator.asr;

import jakarta.annotation.Priority;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.inject.Alternative;

import org.bdinetwork.asr.common.AssociationProvider;

/// The association identity CTN runs the service under.
///
/// @implNote An `@Alternative` with a priority, so it is selected over any other [AssociationProvider] bean on
///           the classpath.
@ApplicationScoped
@Alternative
@Priority(1)
public class DemonstratorAssociationProvider implements AssociationProvider {
    @Override
    public String getLegalName() {
        return "CTN i.o.";
    }

    @Override
    public String getFriendlyName() {
        return "BDI Demonstrator Association";
    }
}
