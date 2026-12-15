import { i18n } from '@/i18n'

import deDE from './locales/demonstrator-de-DE.json'
import enGB from './locales/demonstrator-en-GB.json'
import nlNL from './locales/demonstrator-nl-NL.json'

/**
 * The CTN-owned sentences, merged into the core-ui i18n instance. The bulk-import row errors name CTN's register
 * types (KvK, KBO, Registerart) and the enrichment names are CTN's own enrichers, so they live here and not in
 * the library's catalogs. Importing this module merges
 * them once; the portal's entry point and the spec setup file both import it.
 */
const DEMONSTRATOR_MESSAGES = {
  'en-GB': enGB,
  'nl-NL': nlNL,
  'de-DE': deDE,
}

for (const [locale, messages] of Object.entries(DEMONSTRATOR_MESSAGES)) {
  i18n.global.mergeLocaleMessage(locale, messages)
}
