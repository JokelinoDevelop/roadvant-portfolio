import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";

import { useIsWideScreen } from "@/hooks/use-wide-screen";

/**
 * Where the delivery detail shows its chat. The URL's `chat` flag says
 * whether it is open; wide screens dock it in the detail's side column so
 * the page stays usable, narrower ones slide it in as a sheet.
 */
export function useDeliveryChatLayout() {
  const open = useSearch({
    from: "/_protected/deliveries/$id",
    select: (search) => search.chat,
  });

  const wide = useIsWideScreen();
  const navigate = useNavigate({ from: "/deliveries/$id" });

  const close = useCallback(() => {
    void navigate({
      replace: true,
      search: (previous) => ({ ...previous, chat: false }),
    });
  }, [navigate]);

  // Neither until the width is known, so a hydrating page never flashes
  // the sheet before docking.
  return {
    close,
    docked: open && wide === true,
    sheetOpen: open && wide === false,
  };
}
