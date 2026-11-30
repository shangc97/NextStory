/** Paper & Pine palette, shared across the existing NextStory screens. */
export const Colors = {
  /** Warm paper backgrounds and lighter cards / inputs. */
  background: '#F7F4EB',
  surface: '#FFFCF5',
  /** Reading text stays dark; pine is reserved for actions and selection. */
  ink: '#292D25',
  muted: '#6F7568',
  border: '#DDDCCF',
  borderStrong: '#A4AD9D',
  fill: '#E5EBDF',
  placeholder: '#E6DECA',
  onInk: '#FFFCF5',
  primary: '#315747',
  onPrimary: '#FFFCF5',
  primarySoft: '#E0EADF',
  rose: '#874959',
  roseSoft: '#F2E4DF',
  rating: '#806133',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radius = {
  sm: 8,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

/** Horizontal padding shared by every screen. */
export const ScreenPadding = 24;

/** Wide layouts (web, tablets) keep the phone-sized column from the wireframes. */
export const MaxContentWidth = 480;
