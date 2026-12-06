// Light and dark color palettes (iOS system colors, as in Apple Maps) and the
// System/Light/Dark preference logic. Pure: no React, safe to unit test.

export type ThemePreference = "system" | "light" | "dark";
export type ColorScheme = "light" | "dark";

export const lightColors = {
  blue: "#007AFF",
  blueTint: "#E5F0FF",
  label: "#1C1C1E",
  secondaryLabel: "#6C6C70",
  tertiaryLabel: "#8E8E93",
  separator: "#E5E5EA",
  groupedBackground: "#F2F2F7",
  card: "#FFFFFF",
  elevatedCard: "#FFFFFF",
  fill: "rgba(118, 118, 128, 0.12)",
  mapBackground: "#E8ECF0",
  star: "#FF9500",
  starEmpty: "#D1D1D6",
  green: "#34C759",
  greenText: "#248A3D",
  greenTint: "#E8F8EC",
  greenBorder: "#34C759",
  red: "#FF3B30",
  redText: "#D70015",
  redTint: "#FFEBEA",
  redBorder: "#FF3B30",
  orangeText: "#C93400",
  orangeTint: "#FFF4E5",
  onBlue: "#FFFFFF"
} as const;

export type Palette = {
  [K in keyof typeof lightColors]: string;
};

export const darkColors: Palette = {
  blue: "#0A84FF",
  blueTint: "#0A2A4D",
  label: "#FFFFFF",
  secondaryLabel: "#AEAEB2",
  tertiaryLabel: "#8E8E93",
  separator: "#38383A",
  groupedBackground: "#000000",
  card: "#1C1C1E",
  elevatedCard: "#2C2C2E",
  fill: "rgba(118, 118, 128, 0.24)",
  mapBackground: "#1C1C1E",
  star: "#FF9F0A",
  starEmpty: "#48484A",
  green: "#30D158",
  greenText: "#30D158",
  greenTint: "#0F2E1A",
  greenBorder: "#30D158",
  red: "#FF453A",
  redText: "#FF6961",
  redTint: "#3A1210",
  redBorder: "#FF453A",
  orangeText: "#FF9F0A",
  orangeTint: "#3A2408",
  onBlue: "#FFFFFF"
};

export function resolveScheme(
  preference: ThemePreference,
  systemScheme: string | null | undefined
): ColorScheme {
  if (preference === "light" || preference === "dark")
    return preference;
  return systemScheme === "dark" ? "dark" : "light";
}

export function parsePreference(
  value: unknown
): ThemePreference {
  return value === "light" ||
    value === "dark" ||
    value === "system"
    ? value
    : "system";
}

export function paletteFor(scheme: ColorScheme): Palette {
  return scheme === "dark" ? darkColors : lightColors;
}
