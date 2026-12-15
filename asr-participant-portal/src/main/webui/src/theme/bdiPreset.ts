import { definePreset } from '@primeuix/themes'

import { AsrPreset } from '@/theme/asrPreset'

/**
 * The participant portal's PrimeVue preset: the core-ui preset with the BDI Demonstrator Association's participant
 * tone, so PrimeVue components carry the same colours as the Tailwind tokens in brand.css next to this file.
 *
 * BDI-blue ramp anchored on the participant accent #1677ad (slot 600), bdinetwork.org's #209bd8 darkened to reach
 * WCAG AA with white text.
 */
export const bdiParticipantBlue = {
  50: '#eff5f9',
  100: '#deecf4',
  200: '#bed9e8',
  300: '#96c2da',
  400: '#5ca0c6',
  500: '#3287b7',
  600: '#1677ad',
  700: '#12628e',
  800: '#0f4f72',
  900: '#0b3c57',
  950: '#072434',
} as const

export const BdiParticipantPreset = definePreset(AsrPreset, {
  primitive: {
    bdi: bdiParticipantBlue,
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
  },
})
