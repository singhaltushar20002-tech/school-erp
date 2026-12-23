/** Colours and spacing shared by every screen (light theme for now). */
export const colors = {
  primary: '#1E5EFF',
  primarySoft: '#E8EEFF',
  text: '#11151C',
  muted: '#5E6673',
  border: '#E3E6EB',
  background: '#F5F6F8',
  card: '#FFFFFF',
  danger: '#C62828',
  dangerSoft: '#FDECEC',
  success: '#1B7F3B',
  successSoft: '#E6F4EA',
  warning: '#A15C00',
  warningSoft: '#FFF3E0',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

export const toneColors: Record<Tone, { fg: string; bg: string }> = {
  neutral: { fg: colors.muted, bg: colors.background },
  primary: { fg: colors.primary, bg: colors.primarySoft },
  success: { fg: colors.success, bg: colors.successSoft },
  warning: { fg: colors.warning, bg: colors.warningSoft },
  danger: { fg: colors.danger, bg: colors.dangerSoft },
};
