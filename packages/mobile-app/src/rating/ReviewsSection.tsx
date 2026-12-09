import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  deleteReview,
  fetchReviews,
  updateReview
} from "../main/api";
import type {
  Bathroom,
  Busyness,
  CleanlinessRating
} from "../main/types";
import { cardShadow, radius } from "../main/theme";
import {
  COMMENT_LIMIT,
  commentCounter,
  formatReviewDate,
  normalizeComment,
  reviewAuthorLabel,
  reviewsButtonLabel,
  type Review
} from "./reviews";
import {
  useTheme,
  useThemedStyles
} from "../main/ThemeProvider";
import type { Palette } from "../main/palette";

type Props = {
  bathroomId: string;
  reviewCount: number;
  installationId: string;
  accessToken: string | null;
  // Changes whenever the bathroom summary changes (e.g. a new rating), so an
  // open list reloads.
  refreshKey: string;
  onBathroomUpdated: (bathroom: Bathroom) => void;
};

const busynessOptions: Busyness[] = ["Low", "Medium", "High"];

export function Stars({
  value,
  size = 15,
  onChange
}: {
  value: number;
  size?: number;
  onChange?: (value: CleanlinessRating) => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.stars}>
      {([1, 2, 3, 4, 5] as const).map((star) => {
        const icon = (
          <MaterialCommunityIcons
            name={star <= value ? "star" : "star-outline"}
            size={size}
            color={
              star <= value ? colors.star : colors.starEmpty
            }
          />
        );
        return onChange ? (
          <Pressable
            key={star}
            onPress={() => onChange(star)}
            accessibilityRole="radio"
            accessibilityState={{ selected: star === value }}
            accessibilityLabel={`${star} out of 5 cleanliness`}
            hitSlop={4}>
            {icon}
          </Pressable>
        ) : (
          <View key={star}>{icon}</View>
        );
      })}
    </View>
  );
}

export function BusynessPicker({
  value,
  onChange
}: {
  value: Busyness | null;
  onChange: (value: Busyness) => void;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.busynessRow}>
      {busynessOptions.map((option) => (
        <Pressable
          key={option}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === option }}
          accessibilityLabel={`${option} busyness`}
          onPress={() => onChange(option)}
          style={[
            styles.segment,
            value === option && styles.segmentSelected
          ]}>
          <Text
            style={[
              styles.segmentText,
              value === option && styles.segmentTextSelected
            ]}>
            {option}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function CommentField({
  value,
  onChange,
  onFocus
}: {
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const counter = commentCounter(value);
  return (
    <View>
      <TextInput
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        multiline
        maxLength={COMMENT_LIMIT + 50}
        placeholder="Add a comment (optional)"
        placeholderTextColor={colors.tertiaryLabel}
        selectionColor={colors.blue}
        cursorColor={colors.blue}
        accessibilityLabel="Review comment"
        style={styles.commentInput}
      />
      <Text
        style={[
          styles.counter,
          counter.overLimit && styles.counterOver
        ]}>
        {counter.label}
      </Text>
    </View>
  );
}

export function AnonymousToggle({
  value,
  onChange
}: {
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleText}>
        <Text style={styles.toggleTitle}>Post anonymously</Text>
        <Text style={styles.toggleNote}>
          Hide your username from other people.
        </Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{
          true: colors.green,
          false: colors.separator
        }}
        accessibilityLabel="Post anonymously"
      />
    </View>
  );
}

function ReviewEditor({
  review,
  saving,
  onSave,
  onCancel
}: {
  review: Review;
  saving: boolean;
  onSave: (change: {
    cleanliness: CleanlinessRating;
    busyness: Busyness;
    comment: string | null;
    anonymous: boolean;
  }) => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [cleanliness, setCleanliness] =
    useState<CleanlinessRating>(review.cleanliness);
  const [busyness, setBusyness] = useState<Busyness>(
    review.busyness
  );
  const [comment, setComment] = useState(review.comment ?? "");
  const [anonymous, setAnonymous] = useState(review.anonymous);
  const overLimit = commentCounter(comment).overLimit;
  return (
    <View style={styles.editor}>
      <Stars
        value={cleanliness}
        size={26}
        onChange={setCleanliness}
      />
      <BusynessPicker value={busyness} onChange={setBusyness} />
      <CommentField value={comment} onChange={setComment} />
      <AnonymousToggle
        value={anonymous}
        onChange={setAnonymous}
      />
      <View style={styles.editorActions}>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Cancel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={saving || overLimit}
          onPress={() =>
            onSave({
              cleanliness,
              busyness,
              comment: normalizeComment(comment),
              anonymous
            })
          }
          style={[
            styles.primaryButton,
            (saving || overLimit) && styles.disabled
          ]}>
          {saving ? (
            <ActivityIndicator color={colors.onBlue} />
          ) : (
            <Text style={styles.primaryButtonText}>Save</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

export function ReviewsSection({
  bathroomId,
  reviewCount,
  installationId,
  accessToken,
  refreshKey,
  onBathroomUpdated
}: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(
    null
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<
    number | null
  >(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const request = useRef(0);

  useEffect(() => {
    if (!open) return;
    const current = ++request.current;
    setLoading(true);
    setError("");
    fetchReviews(bathroomId, accessToken)
      .then((loaded) => {
        if (current === request.current) setReviews(loaded);
      })
      .catch((loadError: unknown) => {
        if (current === request.current)
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Reviews could not be loaded."
          );
      })
      .finally(() => {
        if (current === request.current) setLoading(false);
      });
  }, [open, bathroomId, accessToken, refreshKey]);

  async function change(
    reviewId: number,
    action: () => Promise<Bathroom>
  ) {
    setBusyId(reviewId);
    setError("");
    try {
      onBathroomUpdated(await action());
      setEditingId(null);
      setConfirmDeleteId(null);
    } catch (changeError) {
      setError(
        changeError instanceof Error
          ? changeError.message
          : "Your review could not be changed."
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        disabled={reviewCount === 0 && !open}
        onPress={() => setOpen((value) => !value)}
        style={styles.seeReviews}>
        <MaterialCommunityIcons
          name="message-text-outline"
          size={19}
          color={
            reviewCount === 0 && !open
              ? colors.tertiaryLabel
              : colors.blue
          }
        />
        <Text
          style={[
            styles.seeReviewsText,
            reviewCount === 0 && !open && styles.seeReviewsEmpty
          ]}>
          {reviewsButtonLabel(reviewCount, open)}
        </Text>
        {reviewCount > 0 || open ? (
          <MaterialCommunityIcons
            name={open ? "chevron-up" : "chevron-down"}
            size={20}
            color={colors.tertiaryLabel}
          />
        ) : null}
      </Pressable>

      {open ? (
        <View style={styles.list}>
          {loading && reviews.length === 0 ? (
            <ActivityIndicator color={colors.blue} />
          ) : null}
          {error ? (
            <Text
              accessibilityRole="alert"
              style={styles.error}>
              {error}
            </Text>
          ) : null}
          {reviews.map((review) => (
            <View key={review.id} style={styles.reviewCard}>
              <View style={styles.reviewHeader}>
                <View style={styles.avatar}>
                  <MaterialCommunityIcons
                    name={
                      review.demo
                        ? "flask-outline"
                        : review.username
                          ? "account"
                          : "incognito"
                    }
                    size={18}
                    color={colors.secondaryLabel}
                  />
                </View>
                <View style={styles.reviewHeaderText}>
                  <Text style={styles.author}>
                    {reviewAuthorLabel(review)}
                  </Text>
                  <Text style={styles.date}>
                    {formatReviewDate(review)}
                  </Text>
                </View>
              </View>
              {editingId === review.id && accessToken ? (
                <ReviewEditor
                  review={review}
                  saving={busyId === review.id}
                  onCancel={() => setEditingId(null)}
                  onSave={(edit) =>
                    void change(review.id, () =>
                      updateReview(
                        bathroomId,
                        review.id,
                        installationId,
                        accessToken,
                        edit
                      )
                    )
                  }
                />
              ) : (
                <>
                  <View style={styles.ratingRow}>
                    <Stars value={review.cleanliness} />
                    <Text style={styles.busynessPill}>
                      {review.busyness} busyness
                    </Text>
                  </View>
                  {review.comment ? (
                    <Text style={styles.comment}>
                      {review.comment}
                    </Text>
                  ) : null}
                  {review.canDelete && accessToken ? (
                    confirmDeleteId === review.id ? (
                      <View style={styles.confirmRow}>
                        <Text style={styles.confirmText}>
                          Delete this review?
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            setConfirmDeleteId(null)
                          }>
                          <Text style={styles.linkText}>
                            Keep
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busyId === review.id}
                          onPress={() =>
                            void change(review.id, () =>
                              deleteReview(
                                bathroomId,
                                review.id,
                                installationId,
                                accessToken
                              )
                            )
                          }>
                          <Text style={styles.deleteText}>
                            Delete
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <View style={styles.ownerActions}>
                        {review.isMine ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Edit your review"
                            onPress={() => {
                              setConfirmDeleteId(null);
                              setEditingId(review.id);
                            }}>
                            <Text style={styles.linkText}>
                              Edit
                            </Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            review.isMine
                              ? "Delete your review"
                              : "Delete review (admin)"
                          }
                          onPress={() =>
                            setConfirmDeleteId(review.id)
                          }>
                          <Text style={styles.deleteText}>
                            Delete
                          </Text>
                        </Pressable>
                      </View>
                    )
                  ) : null}
                </>
              )}
            </View>
          ))}
          {!loading && !error && reviews.length === 0 ? (
            <Text style={styles.empty}>No reviews yet.</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    section: { marginTop: 14 },
    seeReviews: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      minHeight: 48,
      paddingHorizontal: 14,
      borderRadius: radius.card,
      backgroundColor: colors.card,
      ...cardShadow
    },
    seeReviewsText: {
      flex: 1,
      color: colors.blue,
      fontSize: 17,
      fontWeight: "600"
    },
    seeReviewsEmpty: { color: colors.tertiaryLabel },
    list: { marginTop: 10, gap: 10 },
    reviewCard: {
      padding: 14,
      borderRadius: radius.card,
      backgroundColor: colors.card,
      gap: 8,
      ...cardShadow
    },
    reviewHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10
    },
    avatar: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.groupedBackground,
      alignItems: "center",
      justifyContent: "center"
    },
    reviewHeaderText: { flex: 1 },
    author: {
      color: colors.label,
      fontSize: 15,
      fontWeight: "600"
    },
    date: {
      color: colors.tertiaryLabel,
      fontSize: 13,
      marginTop: 1
    },
    ratingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10
    },
    stars: {
      flexDirection: "row",
      gap: 2,
      alignItems: "center"
    },
    busynessPill: {
      overflow: "hidden",
      color: colors.secondaryLabel,
      backgroundColor: colors.groupedBackground,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 2,
      fontSize: 12,
      fontWeight: "600"
    },
    comment: {
      color: colors.label,
      fontSize: 15,
      lineHeight: 21
    },
    ownerActions: {
      flexDirection: "row",
      gap: 18,
      marginTop: 2
    },
    confirmRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      marginTop: 2
    },
    confirmText: { flex: 1, color: colors.label, fontSize: 14 },
    linkText: {
      color: colors.blue,
      fontSize: 15,
      fontWeight: "600"
    },
    deleteText: {
      color: colors.red,
      fontSize: 15,
      fontWeight: "600"
    },
    empty: { color: colors.secondaryLabel, fontSize: 14 },
    error: { color: colors.red, fontSize: 14 },
    editor: { gap: 12 },
    editorActions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 10
    },
    primaryButton: {
      minWidth: 88,
      minHeight: 40,
      borderRadius: radius.control,
      backgroundColor: colors.blue,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16
    },
    primaryButtonText: {
      color: colors.onBlue,
      fontSize: 15,
      fontWeight: "600"
    },
    secondaryButton: {
      minHeight: 40,
      borderRadius: radius.control,
      backgroundColor: colors.fill,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16
    },
    secondaryButtonText: {
      color: colors.label,
      fontSize: 15,
      fontWeight: "600"
    },
    disabled: { opacity: 0.45 },
    busynessRow: {
      flexDirection: "row",
      backgroundColor: colors.fill,
      borderRadius: radius.control,
      padding: 2
    },
    segment: {
      flex: 1,
      minHeight: 34,
      borderRadius: radius.control - 2,
      alignItems: "center",
      justifyContent: "center"
    },
    segmentSelected: {
      backgroundColor: colors.card,
      ...cardShadow
    },
    segmentText: {
      color: colors.label,
      fontSize: 14,
      fontWeight: "500"
    },
    segmentTextSelected: { fontWeight: "700" },
    commentInput: {
      minHeight: 76,
      borderRadius: radius.control,
      backgroundColor: colors.groupedBackground,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.label,
      fontSize: 16,
      textAlignVertical: "top"
    },
    counter: {
      alignSelf: "flex-end",
      marginTop: 4,
      color: colors.tertiaryLabel,
      fontSize: 12
    },
    counterOver: { color: colors.red, fontWeight: "700" },
    toggleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12
    },
    toggleText: { flex: 1 },
    toggleTitle: {
      color: colors.label,
      fontSize: 16,
      fontWeight: "500"
    },
    toggleNote: {
      color: colors.secondaryLabel,
      fontSize: 13,
      marginTop: 1
    }
  });
