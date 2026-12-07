import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { issueLines, type OpenIssue } from "../main/issues";
import { useThemedStyles } from "../main/ThemeProvider";
import type { Palette } from "../main/palette";

// Red "Issue" box on a bathroom row. Hovering it (web) shows the open
// maintenance issues and moving away hides them; on phones a tap toggles.
export function IssueBadge({
  issues
}: {
  issues: OpenIssue[];
}) {
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  if (!issues.length) return null;
  const lines = issueLines(issues);
  const label =
    issues.length > 1 ? `${issues.length} issues` : "Issue";

  return (
    <View style={styles.anchor}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Maintenance issue: ${lines.join("; ")}`}
        accessibilityState={{ expanded: open }}
        onHoverIn={() => setOpen(true)}
        onHoverOut={() => setOpen(false)}
        onPress={() => setOpen((current) => !current)}
        hitSlop={6}
        style={styles.badge}>
        <MaterialCommunityIcons
          name="alert-circle"
          size={13}
          color="#fff"
        />
        <Text style={styles.badgeText}>{label}</Text>
      </Pressable>
      {open ? (
        <View
          pointerEvents="none"
          accessibilityRole="summary"
          testID="issue-popup"
          style={styles.popup}>
          <Text style={styles.popupTitle}>
            {issues.length > 1
              ? "Maintenance issues"
              : "Maintenance issue"}
          </Text>
          {lines.map((line, index) => (
            <Text
              key={issues[index].id}
              style={styles.popupLine}>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    anchor: { position: "relative", alignSelf: "flex-start" },
    badge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      marginTop: 4,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: colors.red
    },
    badgeText: {
      color: "#fff",
      fontSize: 12,
      fontWeight: "700"
    },
    popup: {
      position: "absolute",
      top: 30,
      left: 0,
      width: 240,
      padding: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.redBorder,
      backgroundColor: colors.redTint,
      zIndex: 20,
      elevation: 12,
      shadowColor: "#000",
      shadowOpacity: 0.18,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 }
    },
    popupTitle: {
      color: colors.redText,
      fontSize: 13,
      fontWeight: "800",
      marginBottom: 4
    },
    popupLine: {
      color: colors.redText,
      fontSize: 13,
      lineHeight: 18
    }
  });
