import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import { Platform, useColorScheme } from "react-native";
import * as SecureStore from "expo-secure-store";
import {
  paletteFor,
  parsePreference,
  resolveScheme,
  type ColorScheme,
  type Palette,
  type ThemePreference
} from "./palette";

const PREFERENCE_KEY = "toilet-tracker-theme";

type Theme = {
  colors: Palette;
  scheme: ColorScheme;
  isDark: boolean;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<Theme | null>(null);

async function loadPreference(): Promise<ThemePreference> {
  try {
    if (Platform.OS === "web")
      return parsePreference(
        window.localStorage.getItem(PREFERENCE_KEY)
      );
    return parsePreference(
      await SecureStore.getItemAsync(PREFERENCE_KEY)
    );
  } catch {
    return "system";
  }
}

async function savePreference(preference: ThemePreference) {
  try {
    if (Platform.OS === "web")
      window.localStorage.setItem(PREFERENCE_KEY, preference);
    else
      await SecureStore.setItemAsync(
        PREFERENCE_KEY,
        preference
      );
  } catch {
    // Not saved (private browsing); the choice still applies this session.
  }
}

// Light/dark appearance: follows the device by default; the account panel
// can override it, and the choice is remembered on this device.
export function ThemeProvider({
  children
}: {
  children: ReactNode;
}) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] =
    useState<ThemePreference>("system");

  useEffect(() => {
    void loadPreference().then(setPreferenceState);
  }, []);

  const theme = useMemo<Theme>(() => {
    const scheme = resolveScheme(preference, systemScheme);
    return {
      colors: paletteFor(scheme),
      scheme,
      isDark: scheme === "dark",
      preference,
      setPreference: (next) => {
        setPreferenceState(next);
        void savePreference(next);
      }
    };
  }, [preference, systemScheme]);

  return (
    <ThemeContext.Provider value={theme}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (theme) return theme;
  // Outside the provider (e.g. isolated tests): light theme.
  return {
    colors: paletteFor("light"),
    scheme: "light",
    isDark: false,
    preference: "system",
    setPreference: () => {}
  };
}

// Builds a component's styles from the current palette, once per palette.
export function useThemedStyles<T>(
  create: (colors: Palette) => T
): T {
  const { colors } = useTheme();
  return useMemo(() => create(colors), [colors, create]);
}
