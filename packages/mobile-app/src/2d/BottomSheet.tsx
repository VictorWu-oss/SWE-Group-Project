import {
  useEffect,
  useMemo,
  useRef,
  type ReactNode
} from "react";
import {
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native";
import {
  sheetDetentHeights,
  snapToDetent,
  type SheetDetent
} from "./sheetDetents";
import {
  useTheme,
  useThemedStyles
} from "../main/ThemeProvider";
import type { Palette } from "../main/palette";

type Props = {
  detent: SheetDetent;
  onDetentChange: (detent: SheetDetent) => void;
  // Dragging this area (grabber + header) resizes the sheet.
  header?: ReactNode;
  children: ReactNode;
};

// Apple Maps-style bottom sheet: three heights, drag the top area to resize,
// release to snap. Built on Animated + PanResponder so it also works on web.
export function BottomSheet({
  detent,
  onDetentChange,
  header,
  children
}: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { height: windowHeight } = useWindowDimensions();
  const heights = useMemo(
    () => sheetDetentHeights(windowHeight),
    [windowHeight]
  );
  const height = useRef(
    new Animated.Value(heights[detent])
  ).current;
  const dragStart = useRef(heights[detent]);
  const latest = useRef({ heights, onDetentChange, detent });
  latest.current = { heights, onDetentChange, detent };
  const settleRef = useRef<(dy: number, vy: number) => void>(
    () => {}
  );
  const settle = (dy: number, vy: number) =>
    settleRef.current(dy, vy);

  useEffect(() => {
    Animated.spring(height, {
      toValue: heights[detent],
      useNativeDriver: false,
      bounciness: 0,
      speed: 18
    }).start();
  }, [detent, height, heights]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dy) > 4 &&
          Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderGrant: () => {
          height.stopAnimation((value) => {
            dragStart.current = value;
          });
        },
        onPanResponderMove: (_event, gesture) => {
          const { heights: current } = latest.current;
          const next = Math.min(
            current.large,
            Math.max(
              current.small,
              dragStart.current - gesture.dy
            )
          );
          height.setValue(next);
        },
        onPanResponderRelease: (_event, gesture) =>
          settle(gesture.dy, gesture.vy),
        // A cancelled gesture (system back swipe, call, browser panning) settles too,
        // instead of leaving the sheet frozen mid-drag.
        onPanResponderTerminate: (_event, gesture) =>
          settle(gesture.dy, 0),
        onPanResponderTerminationRequest: () => false
      }),
    [height]
  );

  function settleImpl(dy: number, vy: number) {
    const {
      heights: current,
      onDetentChange: change,
      detent: active
    } = latest.current;
    const released = dragStart.current - dy;
    const target = snapToDetent(released, vy, current);
    if (target === active) {
      Animated.spring(height, {
        toValue: current[target],
        useNativeDriver: false,
        bounciness: 0,
        speed: 18
      }).start();
    }
    change(target);
  }

  settleRef.current = settleImpl;

  return (
    <Animated.View style={[styles.sheet, { height }]}>
      <View
        {...panResponder.panHandlers}
        style={[
          styles.dragArea,
          Platform.OS === "web" && webGrab
        ]}>
        <View
          accessibilityRole="adjustable"
          accessibilityLabel="Resize panel"
          style={styles.grabber}
        />
        {header}
      </View>
      <View style={styles.body}>{children}</View>
    </Animated.View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    sheet: {
      backgroundColor: colors.groupedBackground,
      borderTopLeftRadius: 14,
      borderTopRightRadius: 14,
      paddingHorizontal: 16,
      shadowColor: "#101828",
      shadowOpacity: 0.12,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: -4 },
      elevation: 12,
      overflow: "hidden"
    },
    dragArea: { paddingTop: 7 },
    grabber: {
      alignSelf: "center",
      width: 38,
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.starEmpty,
      marginBottom: 10
    },
    body: { flex: 1, minHeight: 0 }
  });

// Grab cursor is web-only; native `cursor` accepts only auto/pointer.
const webGrab = { cursor: "grab" } as object;
