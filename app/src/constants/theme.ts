import { useColorScheme } from 'react-native';

import type { Band } from '@/data/latest';

// The website's own palette, so the app and the site look like one thing.
export const Colors = {
  light: { page: '#f9f9f7', surface: '#fcfcfb', ink: '#0b0b0b', ink2: '#52514e', hair: '#e1e0d9', link: '#1a5fb4', onLink: '#ffffff', danger: '#b42318' },
  dark: { page: '#0d0d0d', surface: '#1a1a19', ink: '#ffffff', ink2: '#c3c2b7', hair: '#2c2c2a', link: '#a9cdf7', onLink: '#0b0b0b', danger: '#ff8a80' },
} as const;

export type Theme = { [K in keyof typeof Colors.light]: string };

export function useTheme(): Theme {
  return Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

// Rating bands. Each also has an icon (see bandIcon), so colour is never the only signal.
export const BandStyle: Record<Band, { bg: string; fg: string }> = {
  green: { bg: '#0ca30c', fg: '#0b0b0b' },
  yellow: { bg: '#fab219', fg: '#0b0b0b' },
  orange: { bg: '#ec835a', fg: '#0b0b0b' },
  red: { bg: '#d03b3b', fg: '#ffffff' },
};

export const Space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;
