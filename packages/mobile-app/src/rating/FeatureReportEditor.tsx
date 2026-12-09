// Lets a signed-in user say which amenities and accessibility features they
// found at a restroom. Each answer is Yes, No, or Not sure (clears it).
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import {
  fetchMyFeatureReports,
  saveFeatureReports,
  type FeatureAnswers
} from "../main/api";
import {
  accessibilityKeys,
  amenityKeys,
  type Bathroom,
  type FeatureKey
} from "../main/types";
import {
  useTheme,
  useThemedStyles
} from "../main/ThemeProvider";
import type { Palette } from "../main/palette";

export const featureLabels: Record<FeatureKey, string> = {
  babyChanging: "Baby-changing station",
  menstrualProducts: "Menstrual products",
  hooks: "Hooks",
  shelves: "Shelves",
  wheelchairAccessible: "Wheelchair accessible",
  grabBars: "Grab bars",
  accessibleSink: "Accessible sink",
  stepFreeRoute: "Step-free route"
};

type Answer = boolean | null;
type Draft = Record<FeatureKey, Answer>;

const allKeys: FeatureKey[] = [
  ...amenityKeys,
  ...accessibilityKeys
];
const answerOptions: Array<[Answer, string]> = [
  [true, "Yes"],
  [false, "No"],
  [null, "Not sure"]
];

function toDraft(mine: FeatureAnswers): Draft {
  return Object.fromEntries(
    allKeys.map((key) => [key, mine[key] ?? null])
  ) as Draft;
}

// Only the answers the user changed, so untouched features keep their value.
export function changedAnswers(
  mine: FeatureAnswers,
  draft: Draft
): Partial<Record<FeatureKey, Answer>> {
  const changes: Partial<Record<FeatureKey, Answer>> = {};
  for (const key of allKeys)
    if ((mine[key] ?? null) !== draft[key])
      changes[key] = draft[key];
  return changes;
}

type Props = {
  bathroom: Bathroom;
  installationId: string;
  accessToken: string | null;
  onBathroomUpdated: (bathroom: Bathroom) => void;
};

export function FeatureReportEditor({
  bathroom,
  installationId,
  accessToken,
  onBathroomUpdated
}: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mine, setMine] = useState<FeatureAnswers>({});
  const [draft, setDraft] = useState<Draft>(toDraft({}));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  if (!accessToken) {
    return (
      <Text style={styles.note}>
        Sign in to report which amenities and accessibility
        features this restroom has.
      </Text>
    );
  }

  async function start() {
    if (!accessToken) return;
    setOpen(true);
    setMessage("");
    setError("");
    setLoading(true);
    try {
      const answers = await fetchMyFeatureReports(
        bathroom.id,
        accessToken
      );
      setMine(answers);
      setDraft(toDraft(answers));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Your earlier answers could not be loaded."
      );
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    if (!accessToken) return;
    const changes = changedAnswers(mine, draft);
    if (Object.keys(changes).length === 0) {
      setOpen(false);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await saveFeatureReports(
        bathroom.id,
        installationId,
        changes,
        accessToken
      );
      setMine(result.mine);
      onBathroomUpdated(result.bathroom);
      setOpen(false);
      setMessage("Thanks! Your answers were saved.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Your answers could not be saved."
      );
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <View>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void start();
          }}
          style={({ pressed }) => [
            styles.openButton,
            pressed && styles.pressed
          ]}>
          <Text style={styles.openButtonText}>
            Report what you found
          </Text>
        </Pressable>
        {message ? (
          <Text style={styles.successText}>{message}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>What did you find?</Text>
      <Text style={styles.note}>
        Answer only what you checked. Choose "Not sure" to leave
        a feature unanswered.
      </Text>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={colors.blue}
          style={styles.loading}
        />
      ) : (
        allKeys.map((key) => (
          <View key={key} style={styles.row}>
            <Text style={styles.rowLabel}>
              {featureLabels[key]}
            </Text>
            <View style={styles.options}>
              {answerOptions.map(([value, label]) => {
                const selected = draft[key] === value;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityLabel={`${featureLabels[key]}: ${label}`}
                    accessibilityState={{ selected }}
                    onPress={() =>
                      setDraft((current) => ({
                        ...current,
                        [key]: value
                      }))
                    }
                    style={[
                      styles.chip,
                      selected && styles.chipSelected
                    ]}>
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextSelected
                      ]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))
      )}
      {error ? (
        <Text
          accessibilityRole="alert"
          style={styles.errorText}>
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setOpen(false)}
          style={styles.cancelButton}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={loading || saving}
          onPress={() => {
            void save();
          }}
          style={[
            styles.saveButton,
            (loading || saving) && styles.disabled
          ]}>
          <Text style={styles.saveText}>
            {saving ? "Saving..." : "Save answers"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    pressed: { opacity: 0.7 },
    disabled: { opacity: 0.48 },
    card: {
      marginTop: 12,
      padding: 14,
      borderRadius: 14,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.separator
    },
    title: {
      color: colors.label,
      fontSize: 16,
      fontWeight: "700"
    },
    note: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 6
    },
    loading: { marginVertical: 16 },
    row: { marginTop: 12 },
    rowLabel: {
      color: colors.label,
      fontSize: 14,
      fontWeight: "600"
    },
    options: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 6
    },
    chip: {
      borderWidth: 1,
      borderColor: colors.separator,
      borderRadius: 16,
      paddingHorizontal: 12,
      paddingVertical: 6
    },
    chipSelected: {
      backgroundColor: colors.blueTint,
      borderColor: colors.blue
    },
    chipText: {
      color: colors.secondaryLabel,
      fontSize: 13,
      fontWeight: "600"
    },
    chipTextSelected: { color: colors.blue },
    actions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 10,
      marginTop: 16
    },
    cancelButton: {
      minHeight: 44,
      paddingHorizontal: 16,
      alignItems: "center",
      justifyContent: "center"
    },
    cancelText: {
      color: colors.secondaryLabel,
      fontSize: 15,
      fontWeight: "600"
    },
    saveButton: {
      minHeight: 44,
      paddingHorizontal: 18,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.blue,
      borderRadius: 12
    },
    saveText: {
      color: colors.onBlue,
      fontSize: 15,
      fontWeight: "700"
    },
    openButton: {
      minHeight: 44,
      marginTop: 12,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.blue,
      borderRadius: 12
    },
    openButtonText: {
      color: colors.blue,
      fontSize: 15,
      fontWeight: "700"
    },
    successText: {
      color: colors.greenText,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 10
    },
    errorText: {
      color: colors.redText,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 12
    }
  });
