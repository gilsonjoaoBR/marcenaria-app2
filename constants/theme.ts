/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#1F4D5C';
const tintColorDark = '#fff';

export const Colors = {
  light: {
    text: '#142027',
    background: '#F3F4F6',
    tint: tintColorLight,
    icon: '#6C7782',
    tabIconDefault: '#6C7782',
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: '#ECEDEE',
    background: '#151718',
    tint: tintColorDark,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: tintColorDark,
  },
};

export const AppPalette = {
  bg: '#F3F4F6',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF3F6',
  primary: '#D97A32',
  primaryStrong: '#B95A16',
  primarySoft: '#FCEBD9',
  ink: '#142027',
  inkMuted: '#5B6975',
  border: '#D0D7DE',
  success: '#1FA46A',
  danger: '#C0392B',
  info: '#1F4D5C',
};

export const AppMetrics = {
  radiusSm: 10,
  radiusMd: 14,
  radiusLg: 18,
  spaceXs: 6,
  spaceSm: 10,
  spaceMd: 14,
  spaceLg: 18,
};

export const Shadows = {
  card: {
    shadowColor: '#0A0A0A',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
