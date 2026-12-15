import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { bdiParticipantBlue } from '../bdiPreset'
import { bdiAdminSteel } from '../../../../../../../asr-admin-portal/src/main/webui/src/theme/bdiPreset'

// The BDI Demonstrator Association brand: one mark and one font for both portals, a different tone for each, so a
// presenter can tell the admin portal from the participant portal at a glance.
const PARTICIPANT_CSS = resolve(process.cwd(), 'src/theme/brand.css')
const ADMIN_CSS = resolve(process.cwd(), '../../../../asr-admin-portal/src/main/webui/src/theme/brand.css')

function token(css: string, name: string): string | undefined {
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim()
}

describe('BDI brand', () => {
  const participant = readFileSync(PARTICIPANT_CSS, 'utf8')
  const admin = readFileSync(ADMIN_CSS, 'utf8')

  it('shares the font across both portals', () => {
    expect(token(participant, 'font-sans')).toContain('Poppins')
    expect(token(admin, 'font-sans')).toBe(token(participant, 'font-sans'))
  })

  it('gives each portal its own accent', () => {
    expect(token(participant, 'color-accent')).toBe('#1677ad')
    expect(token(admin, 'color-accent')).toBe('#2c6e91')
  })

  it('puts the admin portal on a deep navy sidebar', () => {
    expect(token(admin, 'color-sidebar')).toBe('#001d2c')
  })

  it('anchors each PrimeVue preset on the accent of its own stylesheet', () => {
    expect(bdiParticipantBlue[600]).toBe(token(participant, 'color-accent'))
    expect(bdiParticipantBlue[50]).toBe(token(participant, 'color-accent-soft'))
    expect(bdiAdminSteel[600]).toBe(token(admin, 'color-accent'))
    expect(bdiAdminSteel[50]).toBe(token(admin, 'color-accent-soft'))
  })
})
