import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Platform } from "react-native";
import { AppProvider } from "../main/AppProvider";
import { ThemeProvider, useTheme } from "../main/ThemeProvider";

// Web: no browser focus box around text fields (the blinking caret shows
// focus, like iOS), and an iOS-blue caret everywhere.
if (Platform.OS === "web" && typeof document !== "undefined") {
  const style = document.createElement("style");
  style.textContent =
    "input:focus, textarea:focus { outline: none !important; box-shadow: none; } input, textarea { caret-color: #007AFF; }";
  document.head.appendChild(style);
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppProvider>
          <ThemedStack />
        </AppProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function ThemedStack() {
  const { colors, isDark } = useTheme();
  if (
    Platform.OS === "web" &&
    typeof document !== "undefined"
  ) {
    document.documentElement.style.colorScheme = isDark
      ? "dark"
      : "light";
    document.body.style.backgroundColor =
      colors.groupedBackground;
  }
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: colors.groupedBackground
          }
        }}>
        <Stack.Screen name="index" />
        <Stack.Screen
          name="bathroom/[id]"
          options={{
            presentation: "modal",
            animation: "slide_from_bottom"
          }}
        />
      </Stack>
    </>
  );
}
