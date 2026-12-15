import { useCallback, useState } from "react";

type DialogState<TPayload> = {
  handleTransitionComplete: (open?: boolean) => void;
  hide: () => void;
  open: boolean;
  payload: TPayload | null;
  show: (payload: TPayload) => void;
};

export function useDialogState<TPayload>(): DialogState<TPayload> {
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<TPayload | null>(null);

  const show = useCallback((next: TPayload) => {
    setPayload(next);
    setOpen(true);
  }, []);

  const hide = useCallback(() => {
    setOpen(false);
  }, []);

  const handleTransitionComplete = useCallback((isOpen?: boolean) => {
    if (isOpen !== true) {
      setPayload(null);
    }
  }, []);

  return { handleTransitionComplete, hide, open, payload, show };
}
