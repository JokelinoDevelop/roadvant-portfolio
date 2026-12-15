import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useState } from "react";

import type { DeliveryDetail } from "../deliveries.types";
import { SendDriverRequestDialog } from "./send-driver-request-dialog";

type RequestedDriverAssignmentProps = { delivery: DeliveryDetail };

/**
 * Opens the driver request dialog that the URL's one-time `assignDriver`
 * asks for (a load just created with a carrier), then drops the request
 * from the URL so a reload or a back navigation does not reopen it.
 */
export function RequestedDriverAssignment({
  delivery,
}: RequestedDriverAssignmentProps) {
  const navigate = useNavigate();

  const requested = useSearch({
    from: "/_protected/deliveries/$id",
    select: (search) => search.assignDriver === true,
  });

  // The page mounts per delivery, so the request is read once, on arrival.
  const [open, setOpen] = useState(
    () => requested && delivery.allowedActions.includes("send_request")
  );

  const dropRequest = useEffectEvent(() => {
    void navigate({
      replace: true,
      search: (previous) => ({ ...previous, assignDriver: undefined }),
      to: ".",
    });
  });

  useEffect(() => {
    if (requested) {
      dropRequest();
    }
  }, [requested]);

  return (
    <SendDriverRequestDialog
      delivery={delivery}
      onOpenChange={setOpen}
      open={open}
    />
  );
}
