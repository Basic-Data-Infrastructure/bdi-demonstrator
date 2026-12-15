package org.bdinetwork.demonstrator.asr;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Properties;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/// `messages/msg_en.properties` repeats the English lines that name the BDI Demonstrator Association, because
/// bdi-marketplace-email's `@Message` templates outrank the default `msg.properties` but not a localized file. Each
/// repeated line must say what `msg.properties` says, and every branded English line must be repeated, or English mail
/// silently falls back to the library's generic wording.
class EnglishMessageOverridesTest {

    private static final String NAME = "BDI Demonstrator Association";

    @Test
    void everyEnglishOverride_equalsTheDefaultFile() throws IOException {
        var defaults = load("messages/msg.properties");
        var english = load("messages/msg_en.properties");

        assertThat(english).isNotEmpty();
        for (var key : english.stringPropertyNames()) {
            assertThat(english.getProperty(key)).as(key).isEqualTo(defaults.getProperty(key));
        }
    }

    @Test
    void everyBrandedDefaultLine_isRepeatedInTheEnglishFile() throws IOException {
        var defaults = load("messages/msg.properties");
        var english = load("messages/msg_en.properties");

        for (var key : defaults.stringPropertyNames()) {
            if (defaults.getProperty(key).contains(NAME)) {
                assertThat(english.getProperty(key)).as(key).isEqualTo(defaults.getProperty(key));
            }
        }
    }

    private static Properties load(String resource) throws IOException {
        var properties = new Properties();
        try (InputStream in = EnglishMessageOverridesTest.class.getClassLoader().getResourceAsStream(resource)) {
            assertThat(in).as(resource).isNotNull();
            properties.load(new InputStreamReader(in, StandardCharsets.UTF_8));
        }
        return properties;
    }
}
