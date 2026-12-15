import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { Customer } from "../customers.types";
import type { CustomerFormSection } from "../shared/customer-form";
import { EditCustomerForm } from "./edit-customer-form";

const sectionTitles: Record<CustomerFormSection, string> = {
  billing: "Edit billing",
  company: "Edit customer",
  detention: "Edit detention charged",
  notes: "Edit notes",
};

/** What changing a part does, where that is not plain from its fields. */
const sectionDescriptions: Partial<Record<CustomerFormSection, string>> = {
  detention:
    "What this customer is charged when a truck waits. Applies to charges from now on.",
};

type EditCustomerDialogProps = {
  organizationId: string;
  customer: Customer;
  /**
   * The part of the profile to edit, from its Edit on the customer's page.
   * The page's own Edit and the list's row edit the company.
   */
  section?: CustomerFormSection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EditCustomerDialog({
  organizationId,
  customer,
  section = "company",
  open,
  onOpenChange,
}: EditCustomerDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || requestClose() === "closed") {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{sectionTitles[section]}</DialogTitle>
          <DialogDescription
            className={sectionDescriptions[section] ? undefined : "sr-only"}
          >
            {sectionDescriptions[section] ??
              `${sectionTitles[section]} for ${customer.name}.`}
          </DialogDescription>
        </DialogHeader>
        <EditCustomerForm
          organizationId={organizationId}
          customer={customer}
          section={section}
          onPendingChange={onPendingChange}
          onSuccess={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
