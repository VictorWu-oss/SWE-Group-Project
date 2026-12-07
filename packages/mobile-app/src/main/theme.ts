// Apple Maps-inspired design tokens (iOS system colors). Shared by the map
// screen, place card, reviews and reports so the app looks consistent.
import { Platform } from "react-native";

import { lightColors } from "./palette";

// Light palette, for code that does not follow the theme. Components should
// use useTheme()/useThemedStyles() from ThemeProvider so dark mode works.
export const colors = lightColors;

// Soft iOS card shadow (elevation for Android, boxShadow-equivalent on web).
export const cardShadow = Platform.select({
  android: { elevation: 2 },
  default: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 }
  }
});

export const radius = {
  card: 14,
  control: 10,
  pill: 16
} as const;
