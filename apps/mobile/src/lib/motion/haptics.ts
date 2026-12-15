import * as Haptics from "expo-haptics";

/**
 * Haptics are a courtesy: a device without a motor, or a platform without
 * support, must never break the action that asked for one.
 */
async function playSafely(feedback: () => Promise<void>) {
  try {
    await feedback();
  } catch {
    // Best-effort feedback; nothing to recover.
  }
}

function play(feedback: () => Promise<void>) {
  void playSafely(feedback);
}

/** The app's haptic vocabulary, so every screen feels the same. */
export const haptics = {
  /** A value or step changed: a slider tick, a toggle. */
  selection: () => play(() => Haptics.selectionAsync()),
  /** A tap on a card, row or chip. */
  lightImpact: () =>
    play(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () =>
    play(() =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    ),
  warning: () =>
    play(() =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    ),
  error: () =>
    play(() =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    ),
};
