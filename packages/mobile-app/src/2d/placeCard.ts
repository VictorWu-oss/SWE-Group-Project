// Selection rules for the Apple Maps-style place card. Pure so they can be
// unit tested without React Native.
import type { WalkingRoute } from "../main/api";

// The open card shows its bathroom even if a rating update makes it stop
// matching the active filters; it closes only when the user closes it.
export function selectedBathroomFor<T extends { id: string }>(
  bathrooms: T[],
  selectedId: string | null
): T | null {
  if (!selectedId) return null;
  return bathrooms.find(({ id }) => id === selectedId) ?? null;
}

export type RouteUpdate = {
  bathroomId: string;
  route: WalkingRoute | null;
};

// A directions request can finish after its card was closed or swapped; only
// updates from the card that is open now may change the map.
export function routeUpdateFor(
  selectedId: string | null,
  update: RouteUpdate
):
  | { apply: true; route: WalkingRoute | null }
  | { apply: false } {
  if (!selectedId || update.bathroomId !== selectedId)
    return { apply: false };
  return { apply: true, route: update.route };
}
