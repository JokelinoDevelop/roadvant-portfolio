import { createContext, use } from "react";

export type AppDialogAction = {
  label: string;
  /** Destructive actions are red; primary is the one filled button. */
  tone?: "primary" | "default" | "destructive";
  /** Runs once the sheet has closed, so it may open another dialog. */
  onPress?: () => void;
};

export type AppDialogRequest = {
  title: string;
  message?: string;
  actions: AppDialogAction[];
  /** Label of the dismiss button; dragging down or tapping the scrim also dismisses. */
  cancelLabel?: string;
  /** Runs once the sheet has closed without an action being chosen. */
  onCancel?: () => void;
};

export const AppDialogContext = createContext<
  ((request: AppDialogRequest) => void) | null
>(null);

/**
 * Opens the app's sheet-style dialog: a title, optional message and actions,
 * replacing the platform alert so confirmations and menus match the app.
 */
export function useAppDialog() {
  const show = use(AppDialogContext);

  if (!show) {
    throw new Error("useAppDialog must be used inside AppDialogProvider");
  }

  return show;
}
