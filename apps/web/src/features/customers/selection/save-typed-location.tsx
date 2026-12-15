import { BookmarkPlus } from "lucide-react";

import { AppButton } from "@/components/app/app-button";
import { Button } from "@/components/ui/button";

import type { CustomerLocation } from "../customers.types";
import { useCreateCustomerLocation } from "../locations/create-customer-location/create-customer-location.mutation";
import { customerLocationFieldsSchema } from "../locations/shared/customer-location-fields-schema";
import type { CustomerLocationFieldsValues } from "../locations/shared/customer-location-fields-schema";

type SaveTypedLocationProps = {
  organizationId: string;
  customerId: string;
  customerName: string | undefined;
  /** The complete typed address as a location. */
  draft: CustomerLocationFieldsValues;
  disabled: boolean;
  /** The new location, which the stop then references. */
  onSaved: (location: CustomerLocation) => void;
  /** The save is in flight; the address must not change under it. */
  onPendingChange: (pending: boolean) => void;
  /** Opens the full location form, for hours, dock notes and a better name. */
  onEditDetails: () => void;
};

/**
 * Offers to keep a complete typed address as one of the customer's
 * locations in one click, linking the stop to it.
 */
export function SaveTypedLocation({
  organizationId,
  customerId,
  customerName,
  draft,
  disabled,
  onSaved,
  onPendingChange,
  onEditDetails,
}: SaveTypedLocationProps) {
  const mutation = useCreateCustomerLocation(organizationId, customerId);
  const parsed = customerLocationFieldsSchema.safeParse(draft);

  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
      <AppButton
        // A draft past a location's limits needs the full form to fix it.
        disabled={!parsed.success || disabled}
        isLoading={mutation.isPending}
        onClick={async () => {
          if (!parsed.success) {
            return;
          }

          onPendingChange(true);

          try {
            onSaved(await mutation.mutateAsync(parsed.data));
          } catch {
            /* The mutation reports the error; the address stays typed. */
          } finally {
            onPendingChange(false);
          }
        }}
        size="sm"
        type="button"
        variant="link"
      >
        {mutation.isPending ? null : <BookmarkPlus aria-hidden="true" />}
        {customerName
          ? `Save as a location for ${customerName}`
          : "Save as a customer location"}
      </AppButton>
      <span aria-hidden="true" className="text-subtle-foreground">
        ·
      </span>
      <Button
        disabled={disabled || mutation.isPending}
        onClick={onEditDetails}
        size="sm"
        type="button"
        variant="ghost"
      >
        Edit details
      </Button>
    </div>
  );
}
