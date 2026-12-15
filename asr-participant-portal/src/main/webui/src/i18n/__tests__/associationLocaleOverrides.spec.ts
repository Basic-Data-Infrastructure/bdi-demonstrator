import { describe, expect, it } from 'vitest'

import { i18n } from '@/i18n'

type MessageTree = { [key: string]: string | MessageTree }

const NAME = 'BDI Demonstrator Association'
const LOCALES = ['en-GB', 'nl-NL', 'de-DE'] as const

// The sentences that name the network the participant belongs to: the demonstrator overrides each one with its
// own association name, so none of the library's generic wording or a former network's name shows through.
const NETWORK_KEYS = [
  'public.register.marketing.eyebrow',
  'participant.overview.leadActive',
  'participant.overview.leadSuspended',
  'participant.overview.tiles.systems.body',
  'participant.profile.systemsPage.lead',
  'participant.suspendedBanner.body',
] as const

const BRAND_KEYS = ['applicant.brand', 'public.brand'] as const

function messageAt(catalog: MessageTree, path: string): string {
  let node: string | MessageTree = catalog
  for (const segment of path.split('.')) {
    if (typeof node === 'string') throw new Error(`Missing message: ${path}`)
    node = node[segment]
    if (node === undefined) throw new Error(`Missing message: ${path}`)
  }
  if (typeof node !== 'string') throw new Error(`Message is not a string: ${path}`)
  return node
}

describe('participant association locale overrides', () => {
  it.each(LOCALES)('%s names the BDI Demonstrator Association in every network sentence', (locale) => {
    const participant = i18n.global.getLocaleMessage(locale) as MessageTree

    for (const key of NETWORK_KEYS) {
      const message = messageAt(participant, key)
      expect(message, `${locale} ${key}`).toContain(NAME)
      expect(message, `${locale} ${key}`).not.toMatch(/\bCTN\b|Connected Trade Network|\bASR\b/)
    }
  })

  it.each(LOCALES)('%s brands the participant app as the BDI Demonstrator Association', (locale) => {
    const participant = i18n.global.getLocaleMessage(locale) as MessageTree

    for (const key of BRAND_KEYS) {
      expect(messageAt(participant, key), `${locale} ${key}`).toBe(NAME)
    }
  })
})