/**
 * The app's one way to vibrate: every call goes through here, so the
 * Profile switch turns all of them off.
 */
import * as Haptics from "expo-haptics";
import { useSettings } from "./store";

const on = () => useSettings.getState().haptics;

export const haptic = {
  notify(type: Haptics.NotificationFeedbackType): void {
    if (on()) Haptics.notificationAsync(type).catch(() => {});
  },
  impact(style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Light): void {
    if (on()) Haptics.impactAsync(style).catch(() => {});
  },
};
