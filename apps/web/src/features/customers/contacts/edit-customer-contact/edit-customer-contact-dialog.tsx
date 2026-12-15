import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { CustomerContact } from "../../customers.types";
import { customerContactFieldsFrom } from "../shared/customer-contact-fields-schema";
import { CustomerContactForm } from "../shared/customer-contact-form";
import { useEditCustomerContact } from "./edit-customer-contact.mutation";

type EditCustomerContactDialogProps = {
  organizationId: string;
  contact: CustomerContact;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EditCustomerContactDialog({
  organizationId,
  contact,
  open,
  onOpenChange,
}: EditCustomerContactDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();
  const mutation = useEditCustomerContact(organizationId, contact.customerId);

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
          <DialogTitle>Edit contact</DialogTitle>
        </DialogHeader>
        <CustomerContactForm
          defaultValues={customerContactFieldsFrom(contact)}
          pending={mutation.isPending}
          submitLabel="Save contact"
          onSubmit={async (body) => {
            onPendingChange(true);

            try {
              await mutation.mutateAsync({ contactId: contact.id, body });
              onOpenChange(false);
            } catch {
              /* Mutation owns the error toast. */
            } finally {
              onPendingChange(false);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
