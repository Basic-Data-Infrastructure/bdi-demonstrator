import { definePreset } from '@primeuix/themes'

import { AsrPreset } from '@/theme/asrPreset'

/**
 * The admin portal's PrimeVue preset: the core-ui preset with the BDI Demonstrator Association's admin tone, so
 * PrimeVue components carry the same colours as the Tailwind tokens in brand.css next to this file.
 *
 * Steel-blue ramp anchored on the admin accent #2c6e91 (slot 600); the deep end of the surface ramp is the BDI navy
 * sidebar (#0b3049 raised, #001d2c base).
 */
export const bdiAdminSteel = {
  50: '#f0f5f7',
  100: '#e1ebf0',
  200: '#c4d6e0',
  300: '#a0bece',
  400: '#6b9ab2',
  500: '#457f9e',
  600: '#2c6e91',
  700: '#245a77',
  800: '#1d4960',
  900: '#163749',
  950: '#0d212c',
} as const

export const BdiAdminPreset = definePreset(AsrPreset, {
  primitive: {
    bdi: bdiAdminSteel,
  },
  semantic: {
    primary: {
      50: '{bdi.50}',
      100: '{bdi.100}',
      200: '{bdi.200}',
      300: '{bdi.300}',
      400: '{bdi.400}',
      500: '{bdi.500}',
      600: '{bdi.600}',
      700: '{bdi.700}',
      800: '{bdi.800}',
      900: '{bdi.900}',
      950: '{bdi.950}',
    },
    colorScheme: {
      light: {
        surface: {
          900: '#0b3049',
          950: '#001d2c',
        },
      },
    },
  },
})
