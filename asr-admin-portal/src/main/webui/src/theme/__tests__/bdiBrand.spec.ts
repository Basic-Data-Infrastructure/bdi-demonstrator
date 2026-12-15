import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { bdiAdminSteel } from '../bdiPreset'

const ADMIN_CSS = resolve(process.cwd(), 'src/theme/brand.css')

function token(css: string, name: string): string | undefined {
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1].trim()
}

describe('BDI admin brand', () => {
  const admin = readFileSync(ADMIN_CSS, 'utf8')

  it('anchors the PrimeVue preset on the same tokens as the admin stylesheet', () => {
    expect(bdiAdminSteel[600]).toBe(token(admin, 'color-accent'))
    expect(bdiAdminSteel[50]).toBe(token(admin, 'color-accent-soft'))
  })
})