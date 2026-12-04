import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/**
 * True when the phone asks for less motion (iOS "Reduce Motion", Android
 * "Remove animations"). Screens then show their finished state at once, as
 * the web page does for `prefers-reduced-motion`.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive) setReduced(value);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}
