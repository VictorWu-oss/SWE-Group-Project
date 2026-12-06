// Apple Maps-inspired design tokens (iOS system colors). Shared by the map
// screen, place card, reviews and reports so the app looks consistent.
import { Platform } from "react-native";

export const colors = {
  blue: "#007AFF",
  blueTint: "#E5F0FF",
  label: "#1C1C1E",
  secondaryLabel: "#6C6C70",
  tertiaryLabel: "#8E8E93",
  separator: "#E5E5EA",
  groupedBackground: "#F2F2F7",
  card: "#FFFFFF",
  fill: "rgba(118, 118, 128, 0.12)",
  star: "#FF9500",
  starEmpty: "#D1D1D6",
  green: "#34C759",
  greenText: "#248A3D",
  greenTint: "#E8F8EC",
  red: "#FF3B30",
  orangeText: "#C93400"
} as const;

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
