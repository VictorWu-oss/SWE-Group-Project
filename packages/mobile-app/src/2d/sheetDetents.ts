// Heights for the Apple Maps-style bottom sheet and the rule for where it
// settles after a drag. Pure so it can be unit tested in Node.
export type SheetDetent = "small" | "medium" | "large";

const ORDER: SheetDetent[] = ["small", "medium", "large"];
const SMALL_HEIGHT = 150;
const FLICK_VELOCITY = 0.5;

export function sheetDetentHeights(
  windowHeight: number
): Record<SheetDetent, number> {
  return {
    small: Math.round(
      Math.min(SMALL_HEIGHT, windowHeight * 0.3)
    ),
    medium: Math.round(windowHeight * 0.5),
    large: Math.round(windowHeight * 0.9)
  };
}

// velocityY follows the gesture: negative means the finger moved up (sheet grows).
export function snapToDetent(
  height: number,
  velocityY: number,
  heights: Record<SheetDetent, number>
): SheetDetent {
  const nearestIndex = ORDER.reduce(
    (best, detent, index) =>
      Math.abs(heights[detent] - height) <
      Math.abs(heights[ORDER[best]] - height)
        ? index
        : best,
    0
  );
  if (velocityY <= -FLICK_VELOCITY)
    return ORDER[Math.min(nearestIndex + 1, ORDER.length - 1)];
  if (velocityY >= FLICK_VELOCITY)
    return ORDER[Math.max(nearestIndex - 1, 0)];
  return ORDER[nearestIndex];
}
