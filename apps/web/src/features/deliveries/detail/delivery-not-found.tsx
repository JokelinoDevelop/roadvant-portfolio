import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

import { RecordNotFound } from "@/components/app/record-not-found";
import { buttonVariants } from "@/components/ui/button";

/** A delivery id that is malformed, removed, or from another organization. */
export function DeliveryNotFound() {
  return (
    <RecordNotFound
      action={
        <Link
          className={buttonVariants({ size: "sm", variant: "outline" })}
          to="/deliveries"
        >
          <ArrowLeft />
          Back to deliveries
        </Link>
      }
      description="This load may have been removed, or it isn't available in this organization."
      title="Load not found"
    />
  );
}
