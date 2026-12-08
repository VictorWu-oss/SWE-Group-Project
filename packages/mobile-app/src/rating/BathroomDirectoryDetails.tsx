import {
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import { indoorSteps } from "../main/indoor";
import {
  formatHoursInterval,
  verifiedLine
} from "../main/hoursFormat";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { Bathroom } from "../main/types";
import {
  useTheme,
  useThemedStyles
} from "../main/ThemeProvider";
import type { Palette } from "../main/palette";

type Props = {
  bathroom: Bathroom;
  directionError: string;
  onOpenDirections: () => void;
  showDirections?: boolean;
};

const amenityLabels = [
  ["babyChanging", "Baby-changing station"],
  ["menstrualProducts", "Menstrual products"],
  ["hooks", "Hooks"],
  ["shelves", "Shelves"]
] as const;

const accessibilityLabels = [
  ["wheelchairAccessible", "Wheelchair accessibility"],
  ["grabBars", "Grab bars"],
  ["accessibleSink", "Accessible sink"],
  ["stepFreeRoute", "Step-free route"]
] as const;

const weekdayLabels: Record<
  "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat",
  string
> = {
  sun: "Sunday",
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday"
};

function formatReportedAt(timestamp: string | null) {
  if (!timestamp) return null;
  return new Date(timestamp).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function featureStatus(
  verified: boolean,
  value: boolean | null | undefined
) {
  if (!verified) return "Unknown (not verified)";
  if (value === true) return "Confirmed";
  if (value === false) return "Confirmed unavailable";
  return "Unknown";
}

function DirectoryFeatureList({
  title,
  verified,
  labels,
  values,
  description
}: {
  title: string;
  verified: boolean;
  labels: ReadonlyArray<readonly [string, string]>;
  values: Record<string, boolean | null> | null;
  description?: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {description ? (
        <Text style={styles.sectionNote}>{description}</Text>
      ) : null}
      {labels.map(([key, label]) => (
        <Text key={key} style={styles.featureLine}>
          {label}: {featureStatus(verified, values?.[key])}
        </Text>
      ))}
    </View>
  );
}

export function BathroomDirectoryDetails({
  bathroom,
  directionError,
  onOpenDirections,
  showDirections = true
}: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insideSteps =
    bathroom.directoryVerified || bathroom.indoorDirections
      ? indoorSteps(bathroom)
      : [];
  return (
    <>
      <Text style={styles.directoryStatus}>
        {bathroom.directoryVerified
          ? verifiedLine(bathroom)
          : "Directory information is unverified. Confirm details locally before relying on them."}
      </Text>

      <View style={styles.hoursCard}>
        <Text style={styles.sectionTitle}>Operating hours</Text>
        <Text
          style={[
            styles.openState,
            bathroom.openStatus === "open" &&
              styles.openStateOpen,
            bathroom.openStatus === "closed" &&
              styles.openStateClosed
          ]}>
          {bathroom.openStatus === "open"
            ? "Expected to be open"
            : bathroom.openStatus === "closed"
              ? "Expected to be closed"
              : "Hours unknown"}
        </Text>
        {bathroom.hours && bathroom.directoryVerified ? (
          Object.entries(bathroom.hours).map(
            ([day, intervals]) => (
              <Text key={day} style={styles.hoursLine}>
                {
                  weekdayLabels[
                    day as keyof typeof weekdayLabels
                  ]
                }
                :{" "}
                {intervals === null
                  ? "Unknown"
                  : intervals.length === 0
                    ? "Closed"
                    : intervals
                        .map(({ open, close }) =>
                          formatHoursInterval(open, close)
                        )
                        .join(", ")}
              </Text>
            )
          )
        ) : (
          <Text style={styles.sectionNote}>
            No verified operating schedule is available.
          </Text>
        )}
        {bathroom.timezone && bathroom.directoryVerified ? (
          <Text style={styles.sectionNote}>
            Local time: {bathroom.timezone}
          </Text>
        ) : null}
        {bathroom.buildingHoursInfo ? (
          <Text style={styles.sectionNote}>
            {bathroom.buildingHoursInfo}
          </Text>
        ) : null}
      </View>

      {showDirections ? (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={onOpenDirections}
            style={({ pressed }) => [
              styles.directionsButton,
              pressed && styles.pressed
            ]}>
            <MaterialCommunityIcons
              name="directions"
              size={20}
              color={colors.onBlue}
            />
            <Text style={styles.directionsText}>
              Get directions
            </Text>
          </Pressable>
          <Text style={styles.sectionNote}>
            ToiletTracker will create an in-app walking route
            using your current location.
          </Text>
          {directionError ? (
            <Text
              accessibilityRole="alert"
              style={styles.errorText}>
              {directionError}
            </Text>
          ) : null}
        </>
      ) : null}
      {insideSteps.length ? (
        <View style={styles.hoursCard}>
          <Text style={styles.sectionTitle}>
            Inside the building
          </Text>
          {insideSteps.map((step) => (
            <Text key={step} style={styles.hoursLine}>
              {step}
            </Text>
          ))}
          <Text style={styles.sectionNote}>
            {bathroom.directoryVerified
              ? 'From Cal Poly Facilities\' building floor plans (2023 space survey; drafts for reference). Floors marked "estimated" come from the room number. Hillside buildings may enter on an upper floor.'
              : "Location details come from a historical campus plan. Current signage and access are unverified."}
          </Text>
        </View>
      ) : null}

      <DirectoryFeatureList
        title="Restroom type and features"
        verified={bathroom.directoryVerified}
        labels={amenityLabels}
        values={bathroom.amenities}
        description={`Restroom type: ${
          bathroom.directoryVerified
            ? bathroom.restroomType?.replace("-", " ") ||
              "Unknown"
            : "Unverified / unknown"
        }`}
      />

      <DirectoryFeatureList
        title="Accessibility"
        verified={bathroom.directoryVerified}
        labels={accessibilityLabels}
        values={bathroom.accessibility}
      />
      <Text style={styles.sectionNote}>
        Unknown information does not mean a feature is
        unavailable. Verify routes and entrances before relying
        on them.
      </Text>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>
          Safety information
        </Text>
        {bathroom.safetyInfo.length === 0 ? (
          <Text style={styles.sectionNote}>
            No approved safety information is available. The app
            does not guarantee that an area is safe.
          </Text>
        ) : (
          bathroom.safetyInfo.map((entry, index) => (
            <View
              key={`${entry.updatedAt}-${index}`}
              style={styles.safetyEntry}>
              <Text style={styles.featureLine}>
                {entry.kind === "user_report"
                  ? entry.verified
                    ? "Reviewed user report"
                    : "User report (unverified)"
                  : entry.verified
                    ? "Source-verified information"
                    : "Unverified source context"}
                : {entry.text}
              </Text>
              <Text style={styles.sectionNote}>
                Source: {entry.source} | Updated{" "}
                {formatReportedAt(entry.updatedAt) || "unknown"}
              </Text>
            </View>
          ))
        )}
      </View>
    </>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    pressed: { opacity: 0.7 },
    directoryStatus: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 10
    },
    hoursCard: {
      marginTop: 16,
      padding: 14,
      backgroundColor: colors.card,
      borderRadius: 14,
      shadowColor: "#000",
      shadowOpacity: 0.08,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2
    },
    sectionCard: {
      marginTop: 18,
      padding: 14,
      borderRadius: 14,
      backgroundColor: colors.card,
      shadowColor: "#000",
      shadowOpacity: 0.08,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2
    },
    sectionTitle: {
      color: colors.label,
      fontSize: 16,
      fontWeight: "700",
      marginBottom: 8
    },
    sectionNote: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 5
    },
    openState: {
      color: colors.secondaryLabel,
      fontSize: 15,
      fontWeight: "700",
      marginBottom: 7
    },
    openStateOpen: { color: colors.greenText },
    openStateClosed: { color: colors.redText },
    hoursLine: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19
    },
    featureLine: {
      color: colors.label,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 4
    },
    safetyEntry: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.separator,
      paddingTop: 8,
      marginTop: 8
    },
    directionsButton: {
      minHeight: 46,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.greenText,
      borderRadius: 12,
      marginTop: 12
    },
    directionsText: {
      color: colors.onBlue,
      fontSize: 15,
      fontWeight: "700"
    },
    errorText: {
      color: colors.redText,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 14
    }
  });
