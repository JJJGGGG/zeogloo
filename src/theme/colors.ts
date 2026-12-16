export type ColorScheme = 'light';

export type ColorRoles = {
  background: { canvas: string };
  surface: { default: string; muted: string; inverse: string };
  text: {
    primary: string;
    secondary: string;
    tertiary: string;
    onAccent: string;
    onInverse: string;
    accent: string;
  };
  action: { primary: string; primaryPressed: string };
  border: { subtle: string; strong: string; emphasis: string };
  money: { income: string; expense: string; incomeSurface: string; expenseSurface: string };
  status: {
    danger: { text: string; surface: string };
    success: { text: string; surface: string };
    warning: { text: string; surface: string };
  };
  scrim: string;
};

// Roles are keyed by scheme so a `dark` entry can be added later without renaming.
export const colorSchemes: Record<ColorScheme, ColorRoles> = {
  light: {
    background: { canvas: '#F4F6F8' },
    surface: { default: '#FFFFFF', muted: '#EEF1F4', inverse: '#111827' },
    text: {
      primary: '#111827',
      secondary: '#4B5563',
      tertiary: '#5F6673',
      onAccent: '#111827',
      onInverse: '#FFFFFF',
      accent: '#127A3E',
    },
    action: { primary: '#2EE86F', primaryPressed: '#1FC060' },
    border: { subtle: '#D5DAE0', strong: '#7D8794', emphasis: '#111827' },
    money: { income: '#127A3E', expense: '#B42318', incomeSurface: '#E7F9EE', expenseSurface: '#FDECEA' },
    status: {
      danger: { text: '#B42318', surface: '#FDECEA' },
      success: { text: '#127A3E', surface: '#E7F9EE' },
      warning: { text: '#8A5A00', surface: '#FFF4E0' },
    },
    scrim: 'rgba(17, 24, 39, 0.4)',
  },
};
