import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';

type OrientationEventWithCompass = DeviceOrientationEvent & { webkitCompassHeading?: number };
type OrientationPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

// Compass heading in degrees clockwise from north, or null when the device
// has no compass (desktop) or access was refused.
export function useDeviceHeading(active: boolean) {
  const [heading, setHeading] = useState<number | null>(null);

  useEffect(() => {
    if (!active) {
      setHeading(null);
      return undefined;
    }
    if (Platform.OS !== 'web') {
      let subscription: { remove: () => void } | null = null;
      let cancelled = false;
      Location.watchHeadingAsync((reading) => {
        const value = reading.trueHeading >= 0 ? reading.trueHeading : reading.magHeading;
        if (Number.isFinite(value) && value >= 0) setHeading(value);
      }).then((sub) => {
        if (cancelled) sub.remove();
        else subscription = sub;
      }).catch(() => setHeading(null));
      return () => {
        cancelled = true;
        subscription?.remove();
      };
    }
    // Web: iOS Safari reports webkitCompassHeading; Android Chrome reports an
    // absolute alpha (counter-clockwise) on deviceorientationabsolute.
    function handleOrientation(event: Event) {
      const orientation = event as OrientationEventWithCompass;
      if (typeof orientation.webkitCompassHeading === 'number') {
        setHeading(orientation.webkitCompassHeading);
      } else if (orientation.absolute && typeof orientation.alpha === 'number') {
        setHeading((360 - orientation.alpha) % 360);
      }
    }
    window.addEventListener('deviceorientationabsolute', handleOrientation);
    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [active]);

  // iOS Safari only allows compass access after a tap; call this from one.
  const requestCompass = useCallback(async () => {
    if (Platform.OS !== 'web' || typeof DeviceOrientationEvent === 'undefined') return;
    const ask = (DeviceOrientationEvent as unknown as OrientationPermission).requestPermission;
    if (ask) {
      try { await ask(); } catch { /* user refused; navigation stays north-up */ }
    }
  }, []);

  return { heading, requestCompass };
}
