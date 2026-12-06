// Decides what each GPS fix means during navigation. Pure so the rules can be
// unit tested: counting is per fix (not per render), inaccurate fixes move
// nothing, arrival is latched, and re-routes are rate limited.
import type { Coordinates } from "../main/types";
import {
  navigationProgress,
  type NavigationProgress,
  type NavigationRoute
} from "./progress.ts";

export type TrackerState = {
  step: number;
  offRouteFixes: number;
  lastRerouteAt: number;
  arrived: boolean;
};

export type Fix = {
  location: Coordinates;
  accuracy: number | null;
};

export const OFF_ROUTE_METERS = 40;
export const REROUTE_EVERY_MS = 15_000;
export const MAX_TRUSTED_ACCURACY_METERS = 30;

export function initialTracker(): TrackerState {
  return {
    step: 0,
    offRouteFixes: 0,
    lastRerouteAt: 0,
    arrived: false
  };
}

export function onFix(
  state: TrackerState,
  route: NavigationRoute,
  fix: Fix,
  now: number
): {
  state: TrackerState;
  progress: NavigationProgress;
  reroute: boolean;
} {
  const measured = navigationProgress(
    route,
    fix.location,
    now,
    state.step
  );
  const trusted =
    fix.accuracy === null ||
    fix.accuracy <= MAX_TRUSTED_ACCURACY_METERS;
  if (!trusted) {
    // Still show the dot and an estimate, but don't let a vague fix advance
    // the turn, declare arrival, or count toward a re-route.
    return {
      state,
      progress: {
        ...measured,
        stepIndex: state.step,
        arrived: state.arrived
      },
      reroute: false
    };
  }
  const arrived = state.arrived || measured.arrived;
  const offRouteFixes =
    measured.offRouteMeters > OFF_ROUTE_METERS
      ? state.offRouteFixes + 1
      : 0;
  const reroute =
    !arrived &&
    offRouteFixes >= 2 &&
    now - state.lastRerouteAt >= REROUTE_EVERY_MS;
  return {
    state: {
      step: measured.stepIndex,
      offRouteFixes: reroute ? 0 : offRouteFixes,
      lastRerouteAt: reroute ? now : state.lastRerouteAt,
      arrived
    },
    progress: { ...measured, arrived },
    reroute
  };
}

const MIN_HEADING_CHANGE = 3;
const MIN_HEADING_INTERVAL_MS = 100;

// Compass sensors fire ~60 times a second; only pass on real turns, ~10/s.
export function shouldUpdateHeading(
  previous: number | null,
  next: number,
  lastAt: number,
  now: number
) {
  if (previous === null) return true;
  if (now - lastAt < MIN_HEADING_INTERVAL_MS) return false;
  const difference = Math.abs(
    ((next - previous + 540) % 360) - 180
  );
  return difference >= MIN_HEADING_CHANGE;
}
