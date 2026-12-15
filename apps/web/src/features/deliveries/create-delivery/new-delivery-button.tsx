import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";

import { useOpenCreateDelivery } from "./create-delivery-provider";

/** The page-level primary action; hidden without an organization. */
export function NewDeliveryButton() {
  const openCreateDelivery = useOpenCreateDelivery();

  if (!openCreateDelivery) {
    return null;
  }

  return (
    <Button aria-label="New load" onClick={openCreateDelivery}>
      <Plus aria-hidden="true" />
      <span className="hidden sm:inline">New load</span>
      <Kbd aria-hidden="true" className="hidden sm:inline-flex">
        C
      </Kbd>
    </Button>
  );
}
