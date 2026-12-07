import { useEffect, useState } from "react";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import type {
  MaintenanceCategory,
  MaintenanceReport,
  MaintenanceReportStatus
} from "../main/types";
import {
  deleteMaintenanceReport,
  fetchMaintenanceReports,
  resolveMaintenanceReport,
  submitMaintenanceReport
} from "../main/api";
import { reportTone, resolvedLabel } from "../main/account";
import { cardShadow, radius } from "../main/theme";
import {
  useTheme,
  useThemedStyles
} from "../main/ThemeProvider";
import type { Palette } from "../main/palette";

type Props = {
  bathroomId: string;
  installationId: string;
  // Signed-in users can mark reports resolved; admins can delete them.
  accessToken?: string | null;
  // Called after a report is filed, resolved or deleted, so the bathroom's
  // red "Issue" badge and map pin can refresh.
  onReportsChanged?: () => void;
};

const categories: MaintenanceCategory[] = [
  "cleanliness",
  "supplies",
  "fixture",
  "accessibility",
  "safety",
  "other"
];

const statusLabels: Record<MaintenanceReportStatus, string> = {
  open: "Submitted",
  in_progress: "In progress",
  resolved: "Resolved",
  dismissed: "Closed"
};

function formatUpdatedAt(timestamp: string) {
  return new Date(timestamp).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

export function MaintenanceReportsSection({
  bathroomId,
  installationId,
  accessToken = null,
  onReportsChanged
}: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [reports, setReports] = useState<MaintenanceReport[]>(
    []
  );
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [category, setCategory] =
    useState<MaintenanceCategory | null>(null);
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const [busyReportId, setBusyReportId] = useState<
    number | null
  >(null);
  const [actionError, setActionError] = useState("");

  async function resolve(report: MaintenanceReport) {
    if (!accessToken) return;
    setBusyReportId(report.id);
    setActionError("");
    try {
      const updated = await resolveMaintenanceReport(
        bathroomId,
        report.id,
        accessToken
      );
      onReportsChanged?.();
      setReports((current) =>
        current.map((item) =>
          item.id === updated.id
            ? { ...updated, canDelete: item.canDelete }
            : item
        )
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "The report could not be updated."
      );
    } finally {
      setBusyReportId(null);
    }
  }

  async function remove(report: MaintenanceReport) {
    if (!accessToken) return;
    setBusyReportId(report.id);
    setActionError("");
    try {
      await deleteMaintenanceReport(
        bathroomId,
        report.id,
        accessToken
      );
      setReports((current) =>
        current.filter((item) => item.id !== report.id)
      );
      onReportsChanged?.();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "The report could not be deleted."
      );
    } finally {
      setBusyReportId(null);
    }
  }

  useEffect(() => {
    let active = true;
    setReports([]);
    setLoadError("");
    fetchMaintenanceReports(bathroomId, accessToken)
      .then((result) => {
        if (active) setReports(result);
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Maintenance reports are currently unavailable."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [bathroomId, reload, accessToken]);

  async function submit() {
    if (
      !category ||
      description.trim().length < 5 ||
      submitting
    )
      return;
    setSubmitting(true);
    setSubmitError("");
    setMessage("");
    try {
      const report = await submitMaintenanceReport(
        bathroomId,
        installationId,
        category,
        description,
        accessToken
      );
      setReports((current) => [report, ...current]);
      onReportsChanged?.();
      setDescription("");
      setCategory(null);
      setMessage(
        "Maintenance report submitted. It is not yet verified by staff."
      );
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Your maintenance report could not be submitted. Please retry."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionTitle}>
        Report a maintenance issue
      </Text>
      <Text style={styles.sectionNote}>
        Reports are sent for follow-up; submission does not mean
        staff have confirmed or resolved the issue. Do not
        include names or contact details.
      </Text>
      <View style={styles.categoryOptions}>
        {categories.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{
              selected: category === option
            }}
            onPress={() => setCategory(option)}
            style={[
              styles.categoryChip,
              category === option && styles.selected
            ]}>
            <Text
              style={[
                styles.categoryText,
                category === option && styles.selectedText
              ]}>
              {option}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder="Describe the issue (5–500 characters)"
        placeholderTextColor={colors.tertiaryLabel}
        multiline
        maxLength={500}
        accessibilityLabel="Maintenance issue description"
        style={styles.input}
      />
      <Pressable
        accessibilityRole="button"
        disabled={
          !category ||
          description.trim().length < 5 ||
          submitting
        }
        onPress={() => {
          void submit();
        }}
        style={[
          styles.submitButton,
          (!category ||
            description.trim().length < 5 ||
            submitting) &&
            styles.disabled
        ]}>
        {submitting ? (
          <ActivityIndicator color={colors.onBlue} />
        ) : (
          <Text style={styles.submitText}>
            Submit maintenance report
          </Text>
        )}
      </Pressable>
      {message ? (
        <Text
          accessibilityRole="alert"
          style={styles.successText}>
          {message}
        </Text>
      ) : null}
      {submitError ? (
        <Text
          accessibilityRole="alert"
          style={styles.errorText}>
          {submitError}
        </Text>
      ) : null}
      {loadError ? (
        <View>
          <Text
            accessibilityRole="alert"
            style={styles.errorText}>
            {loadError}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setReload((current) => current + 1)}
            style={styles.retryButton}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
      <Text style={styles.sectionTitle}>Recent reports</Text>
      {reports.length === 0 ? (
        <Text style={styles.sectionNote}>
          {loadError
            ? "Reports could not be loaded."
            : "No maintenance reports yet."}
        </Text>
      ) : (
        reports.map((report) => {
          const tone = reportTone(report.status);
          return (
            <View
              key={report.id}
              style={[
                styles.reportRow,
                tone === "problem" && styles.reportProblem,
                tone === "resolved" && styles.reportResolved
              ]}>
              <View style={styles.reportHeader}>
                <MaterialCommunityIcons
                  name={
                    tone === "resolved"
                      ? "check-circle"
                      : tone === "problem"
                        ? "alert-circle"
                        : "minus-circle"
                  }
                  size={20}
                  color={
                    tone === "resolved"
                      ? colors.greenText
                      : tone === "problem"
                        ? colors.redText
                        : colors.tertiaryLabel
                  }
                />
                <Text style={styles.reportCategory}>
                  {report.category.charAt(0).toUpperCase() +
                    report.category.slice(1)}
                </Text>
                <Text
                  style={[
                    styles.statusPill,
                    tone === "problem" && styles.statusProblem,
                    tone === "resolved" && styles.statusResolved
                  ]}>
                  {statusLabels[report.status]}
                </Text>
              </View>
              <Text style={styles.reportText}>
                {report.description}
              </Text>
              <Text style={styles.reportDate}>
                Reported {formatUpdatedAt(report.createdAt)}
              </Text>
              {tone === "resolved" ? (
                <Text style={styles.resolvedText}>
                  {resolvedLabel(report) ||
                    `Resolved ${formatUpdatedAt(report.updatedAt)}`}
                </Text>
              ) : tone === "problem" ? (
                <Text style={styles.problemText}>
                  Needs attention
                </Text>
              ) : null}
              <View style={styles.reportActions}>
                {tone === "problem" && accessToken ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busyReportId === report.id}
                    onPress={() => void resolve(report)}
                    style={styles.resolveButton}>
                    <MaterialCommunityIcons
                      name="check"
                      size={16}
                      color={colors.onBlue}
                    />
                    <Text style={styles.resolveText}>
                      Mark resolved
                    </Text>
                  </Pressable>
                ) : null}
                {report.canDelete && accessToken ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete report"
                    disabled={busyReportId === report.id}
                    onPress={() => void remove(report)}>
                    <Text style={styles.deleteText}>
                      Delete
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    sectionCard: {
      marginTop: 18,
      padding: 14,
      borderRadius: radius.card,
      backgroundColor: colors.groupedBackground
    },
    sectionTitle: {
      color: colors.label,
      fontSize: 20,
      fontWeight: "700",
      marginBottom: 8
    },
    sectionNote: {
      color: colors.secondaryLabel,
      fontSize: 13,
      lineHeight: 19,
      marginTop: 5
    },
    categoryOptions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 7,
      marginTop: 10
    },
    categoryChip: {
      borderWidth: 1,
      borderColor: colors.separator,
      borderRadius: 16,
      paddingHorizontal: 10,
      paddingVertical: 7
    },
    categoryText: {
      color: colors.secondaryLabel,
      fontSize: 13,
      fontWeight: "600",
      textTransform: "capitalize"
    },
    selected: {
      backgroundColor: colors.blueTint,
      borderColor: colors.blue
    },
    selectedText: { color: colors.blue },
    input: {
      minHeight: 92,
      textAlignVertical: "top",
      padding: 12,
      borderWidth: 1,
      borderColor: colors.separator,
      borderRadius: 12,
      backgroundColor: colors.card,
      color: colors.label,
      fontSize: 15,
      marginTop: 12
    },
    submitButton: {
      minHeight: 48,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.blue,
      borderRadius: 14,
      marginTop: 16
    },
    disabled: { opacity: 0.48 },
    submitText: {
      color: colors.onBlue,
      fontSize: 16,
      fontWeight: "700"
    },
    successText: {
      color: colors.greenText,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 14
    },
    errorText: {
      color: colors.redText,
      fontSize: 14,
      lineHeight: 20,
      marginTop: 14
    },
    retryButton: {
      alignSelf: "flex-start",
      paddingVertical: 8,
      paddingRight: 10
    },
    retryText: {
      color: colors.blue,
      fontSize: 13,
      fontWeight: "600"
    },
    reportProblem: {
      backgroundColor: colors.redTint,
      borderColor: colors.redBorder
    },
    reportResolved: {
      backgroundColor: colors.greenTint,
      borderColor: colors.greenBorder
    },
    statusProblem: {
      color: colors.redText,
      backgroundColor: colors.card
    },
    statusResolved: {
      color: colors.greenText,
      backgroundColor: colors.card
    },
    resolvedText: {
      color: colors.greenText,
      fontSize: 14,
      fontWeight: "600"
    },
    problemText: {
      color: colors.redText,
      fontSize: 14,
      fontWeight: "600"
    },
    reportActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 18,
      marginTop: 2
    },
    resolveButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      backgroundColor: colors.greenText,
      borderRadius: radius.control,
      paddingHorizontal: 12,
      paddingVertical: 8
    },
    resolveText: {
      color: colors.onBlue,
      fontSize: 14,
      fontWeight: "700"
    },
    deleteText: {
      color: colors.red,
      fontSize: 15,
      fontWeight: "600"
    },
    reportRow: {
      marginTop: 10,
      padding: 14,
      borderRadius: radius.card,
      backgroundColor: colors.card,
      gap: 6,
      ...cardShadow
    },
    reportHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8
    },
    reportCategory: {
      flex: 1,
      color: colors.label,
      fontSize: 17,
      fontWeight: "600"
    },
    statusPill: {
      overflow: "hidden",
      color: colors.blue,
      backgroundColor: colors.blueTint,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 3,
      fontSize: 12,
      fontWeight: "700"
    },
    reportText: {
      color: colors.label,
      fontSize: 15,
      lineHeight: 21
    },
    reportDate: {
      color: colors.tertiaryLabel,
      fontSize: 13
    }
  });
