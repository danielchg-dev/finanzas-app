// Paleta oscura estilo fintech. Todos los colores de la app salen de aquí.
export const colors = {
  background: '#0B0F14',
  surface: '#131A22',
  surfaceRaised: '#1A232E',
  border: '#263241',
  borderFocus: '#3B4B5F',

  text: '#F1F5F9',
  textMuted: '#94A3B8',
  textSubtle: '#64748B',

  primary: '#22C55E',
  primaryPressed: '#16A34A',
  onPrimary: '#03140A',

  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.12)',
  success: '#4ADE80',
  successSoft: 'rgba(74, 222, 128, 0.12)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.12)',
  info: '#38BDF8',
  infoSoft: 'rgba(56, 189, 248, 0.12)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
} as const;

export const fontSize = {
  caption: 13,
  body: 16,
  subtitle: 18,
  title: 28,
  display: 34,
} as const;

// Ancho máximo del contenido en pantallas grandes (web, tablets)
export const maxContentWidth = 480;

/** Colores que el usuario puede elegir para cuentas y categorías. */
export const accentColors = [
  '#22C55E',
  '#38BDF8',
  '#A78BFA',
  '#F472B6',
  '#FB923C',
  '#FACC15',
  '#2DD4BF',
  '#F87171',
] as const;
