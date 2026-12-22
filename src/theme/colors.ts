/** Colour tokens from docs/DESIGN.md. Mirrored as CSS variables in tokens.css. */
export const colors = {
  bg: '#0E0F11',
  surface: '#17191D',
  surface2: '#1A1D22',
  field: '#22262C',
  track: '#2A2E35',
  border: '#23262B',
  tabBar: '#131518',
  text: '#F4F5F6',
  textMuted: '#A3A9B0',
  accent: '#C8F65A',
  onAccent: '#0E0F11',
  accentSoft: '#1E2A12',
  accentSoftText: '#DCEFC0',
  protein: '#5AA9FF',
  carbs: '#FFA94D',
  fat: '#F27BBF',
  fibre: '#7EE2A8',
  warn: '#FFA94D',
  muscleMain: '#E5352B',
  muscleHelp: '#F5A033',
} as const;

export type ColorToken = keyof typeof colors;
