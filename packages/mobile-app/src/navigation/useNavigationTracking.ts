import { useEffect, useRef, useState } from "react";
import * as Location from "expo-location";
import {
  fetchWalkingRoute,
  type WalkingRoute
} from "../main/api";
import type { Coordinates } from "../main/types";
import {
  navigationProgress,
  type NavigationProgress
} from "./progress";
import { initialTracker, onFix } from "./tracker";

type Options = {
  active: boolean;
  initialRoute: WalkingRoute | null;
  initialLocation: Coordinates | null;
  destination: Coordinates | null;
};

// Follows the device's live GPS while navigating, keeps progress along the
// route, and re-routes when the walker leaves it. Each GPS fix is judged once
// (see tracker.ts); compass and other re-renders don't count as fixes.
export function useNavigationTracking({
  active,
  initialRoute,
  initialLocation,
  destination
}: Options) {
  const [route, setRoute] = useState<WalkingRoute | null>(
    initialRoute
  );
  const [location, setLocation] = useState<Coordinates | null>(
    initialLocation
  );
  const [progress, setProgress] =
    useState<NavigationProgress | null>(null);
  const [courseHeading, setCourseHeading] = useState<
    number | null
  >(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const tracker = useRef(initialTracker());
  // Each navigation is a new session; late re-route results from an earlier
  // session are ignored.
  const session = useRef(0);
  const routeRef = useRef(initialRoute);
  const destinationRef = useRef(destination);
  destinationRef.current = destination;

  useEffect(() => {
    session.current += 1;
    tracker.current = initialTracker();
    routeRef.current = initialRoute;
    setRoute(initialRoute);
    setLocation(initialLocation);
    setCourseHeading(null);
    setNow(Date.now());
    setError("");
    setProgress(
      initialRoute && initialLocation
        ? navigationProgress(
            initialRoute,
            initialLocation,
            Date.now()
          )
        : null
    );
  }, [initialRoute, initialLocation]);

  useEffect(() => {
    if (!active) return undefined;
    const mySession = session.current;
    let subscription: { remove: () => void } | null = null;
    let cancelled = false;

    function handleFix(position: Location.LocationObject) {
      if (cancelled) return;
      const here = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      };
      const fixTime = Date.now();
      setLocation(here);
      setNow(fixTime);
      const course = position.coords.heading;
      setCourseHeading(
        typeof course === "number" &&
          course >= 0 &&
          (position.coords.speed ?? 0) > 0.5
          ? course
          : null
      );
      const current = routeRef.current;
      if (!current) return;
      const result = onFix(
        tracker.current,
        current,
        {
          location: here,
          accuracy:
            typeof position.coords.accuracy === "number"
              ? position.coords.accuracy
              : null
        },
        fixTime
      );
      tracker.current = result.state;
      setProgress(result.progress);
      const target = destinationRef.current;
      if (!result.reroute || !target) return;
      fetchWalkingRoute(here, target)
        .then((next) => {
          if (cancelled || session.current !== mySession)
            return;
          routeRef.current = next;
          tracker.current = {
            ...tracker.current,
            step: 0,
            offRouteFixes: 0
          };
          setRoute(next);
          setError("");
        })
        .catch(() => {
          if (cancelled || session.current !== mySession)
            return;
          setError(
            "Can't update the route right now. Keep going or check your connection."
          );
        });
    }

    Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.BestForNavigation,
        distanceInterval: 2,
        timeInterval: 1000
      },
      handleFix
    )
      .then((sub) => {
        if (cancelled) sub.remove();
        else subscription = sub;
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Live location is unavailable. Check that location access is on."
          );
      });
    const ticker = setInterval(
      () => setNow(Date.now()),
      30_000
    );
    return () => {
      cancelled = true;
      subscription?.remove();
      clearInterval(ticker);
    };
  }, [active]);

  // Keep the arrival clock current between fixes.
  const liveProgress = progress
    ? {
        ...progress,
        arrival: new Date(
          now + Math.round(progress.remainingSeconds) * 1000
        )
      }
    : null;
  return {
    route,
    location,
    progress: liveProgress,
    courseHeading,
    error
  };
}
