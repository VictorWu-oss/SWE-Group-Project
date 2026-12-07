import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTheme, useThemedStyles } from "./ThemeProvider";
import type { Palette } from "./palette";

type Props = {
  title: string;
  message: string;
  loading?: boolean;
  actionLabel?: string;
  onAction?: () => void;
};

export function ScreenState({
  title,
  message,
  loading = false,
  actionLabel,
  onAction
}: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator size="large" color={colors.blue} />
      ) : null}
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={({ pressed }) => [
            styles.action,
            pressed && styles.actionPressed
          ]}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 28,
      gap: 12,
      backgroundColor: colors.groupedBackground
    },
    title: {
      color: colors.label,
      fontWeight: "700",
      fontSize: 20,
      textAlign: "center"
    },
    message: {
      color: colors.secondaryLabel,
      textAlign: "center",
      fontSize: 14,
      lineHeight: 20
    },
    action: {
      backgroundColor: colors.blue,
      paddingHorizontal: 20,
      paddingVertical: 11,
      borderRadius: 12
    },
    actionPressed: { opacity: 0.8 },
    actionText: {
      color: colors.onBlue,
      fontSize: 14,
      fontWeight: "700"
    }
  });
