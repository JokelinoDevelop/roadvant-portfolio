import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { Customer } from "../../customers.types";
import { emptyCustomerContactFields } from "../shared/customer-contact-fields-schema";
import { CustomerContactForm } from "../shared/customer-contact-form";
import { useCreateCustomerContact } from "./create-customer-contact.mutation";

type CreateCustomerContactDialogProps = {
  organizationId: string;
  customer: Pick<Customer, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CreateCustomerContactDialog({
  organizationId,
  customer,
  open,
  onOpenChange,
}: CreateCustomerContactDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();
  const mutation = useCreateCustomerContact(organizationId, customer.id);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || requestClose() === "closed") {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add contact</DialogTitle>
          <DialogDescription>
            Save someone at {customer.name}; their email is suggested when you
            share tracking.
          </DialogDescription>
        </DialogHeader>
        <CustomerContactForm
          defaultValues={emptyCustomerContactFields}
          pending={mutation.isPending}
          submitLabel="Add contact"
          onSubmit={async (body) => {
            onPendingChange(true);

            try {
              await mutation.mutateAsync(body);
              onOpenChange(false);
            } catch {
              /* The mutation reports the error; retain the draft. */
            } finally {
              onPendingChange(false);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
