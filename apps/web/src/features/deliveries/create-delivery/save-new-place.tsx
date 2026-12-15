import { BookmarkPlus } from "lucide-react";

import { AppButton } from "@/components/app/app-button";
import type { CustomerLocation } from "@/features/customers/customers.types";
import { useCreateCustomerLocation } from "@/features/customers/locations/create-customer-location/create-customer-location.mutation";
import {
  customerLocationFieldsSchema,
  emptyCustomerLocationFields,
} from "@/features/customers/locations/shared/customer-location-fields-schema";

import type { PlannedStop } from "./create-delivery-form.options";

type SaveNewPlaceProps = {
  organizationId: string;
  customerId: string;
  customerName: string | null;
  stop: PlannedStop;
  /** The saved place, which the stop then references. */
  onSaved: (location: CustomerLocation) => void;
};

/** The typed place as one of the customer's saved places, with the stop's note as its instructions. */
function placeDraft(stop: PlannedStop) {
  return {
    ...emptyCustomerLocationFields(stop.timeZone || "UTC"),
    name: stop.locationName,
    street: stop.street,
    city: stop.city,
    region: stop.region,
    postalCode: stop.postalCode,
    country: stop.country,
    defaultInstructions: stop.instructions,
  };
}

/**
 * Keeps a new place typed into a stop as a saved place for the customer, so
 * the next load finds it in the search. Needs a name, street, city and
 * country; until then it says what is missing.
 */
export function SaveNewPlace({
  organizationId,
  customerId,
  customerName,
  stop,
  onSaved,
}: SaveNewPlaceProps) {
  const mutation = useCreateCustomerLocation(organizationId, customerId);
  const parsed = customerLocationFieldsSchema.safeParse(placeDraft(stop));
  const [issue] = parsed.success ? [] : parsed.error.issues;

  return (
    <div className="text-control flex flex-wrap items-center gap-x-3 gap-y-1">
      <AppButton
        disabled={!parsed.success}
        isLoading={mutation.isPending}
        onClick={async () => {
          if (!parsed.success) {
            return;
          }

          try {
            onSaved(await mutation.mutateAsync(parsed.data));
          } catch {
            // The mutation toasts its failure; the address stays typed.
          }
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        {mutation.isPending ? null : <BookmarkPlus aria-hidden="true" />}
        {customerName ? `Save place for ${customerName}` : "Save place"}
      </AppButton>
      {issue ? (
        <span className="text-muted-foreground">
          {issue.message} to save it.
        </span>
      ) : null}
    </div>
  );
}
