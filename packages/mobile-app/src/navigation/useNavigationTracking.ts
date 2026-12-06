import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { fetchWalkingRoute, type WalkingRoute } from '../main/api';
import type { Coordinates } from '../main/types';
import { navigationProgress, type NavigationProgress } from './progress';

const OFF_ROUTE_METERS = 40;
const REROUTE_EVERY_MS = 15_000;

type Options = {
  active: boolean;
  initialRoute: WalkingRoute | null;
  initialLocation: Coordinates | null;
  destination: Coordinates | null;
};

// Follows the device's live GPS while navigating, keeps progress along the
// route, and re-routes when the walker leaves it.
export function useNavigationTracking({ active, initialRoute, initialLocation, destination }: Options) {
  const [route, setRoute] = useState<WalkingRoute | null>(initialRoute);
  const [location, setLocation] = useState<Coordinates | null>(initialLocation);
  const [speedCourse, setSpeedCourse] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState('');
  const step = useRef(0);
  const offRouteFixes = useRef(0);
  const lastReroute = useRef(0);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    setRoute(initialRoute);
    setLocation(initialLocation);
    step.current = 0;
    offRouteFixes.current = 0;
    setError('');
  }, [initialRoute, initialLocation]);

  useEffect(() => {
    if (!active) return undefined;
    let subscription: { remove: () => void } | null = null;
    let cancelled = false;
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 2, timeInterval: 1000 },
      (position) => {
        if (cancelled) return;
        setLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        const course = position.coords.heading;
        setSpeedCourse(typeof course === 'number' && course >= 0 && (position.coords.speed ?? 0) > 0.5 ? course : null);
        setNow(Date.now());
      },
    ).then((sub) => {
      if (cancelled) sub.remove();
      else subscription = sub;
    }).catch(() => {
      if (!cancelled) setError('Live location is unavailable. Check that location access is on.');
    });
    const ticker = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      cancelled = true;
      subscription?.remove();
      clearInterval(ticker);
    };
  }, [active]);

  const progress: NavigationProgress | null = route && location
    ? navigationProgress(route, location, now, step.current)
    : null;
  if (progress) step.current = progress.stepIndex;

  useEffect(() => {
    if (!active || !progress || !location || !destination || progress.arrived) return;
    if (progress.offRouteMeters <= OFF_ROUTE_METERS) {
      offRouteFixes.current = 0;
      return;
    }
    offRouteFixes.current += 1;
    if (offRouteFixes.current < 2 || Date.now() - lastReroute.current < REROUTE_EVERY_MS) return;
    lastReroute.current = Date.now();
    fetchWalkingRoute(location, destination)
      .then((next) => {
        if (!activeRef.current) return;
        step.current = 0;
        offRouteFixes.current = 0;
        setRoute(next);
      })
      .catch(() => { /* keep the current route; try again after the wait */ });
  });

  return { route, location, progress, courseHeading: speedCourse, error };
}
