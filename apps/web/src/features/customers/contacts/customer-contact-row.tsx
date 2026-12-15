import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { useState } from "react";

import { RowMoreMenu } from "@/components/table/row-more-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { getInitials } from "@/utils/get-initials";

import type { CustomerContact } from "../customers.types";
import { ContactLink } from "../shared/contact-link";
import { useArchiveCustomerContact } from "./archive-customer-contact/archive-customer-contact.mutation";
import { EditCustomerContactDialog } from "./edit-customer-contact/edit-customer-contact-dialog";
import { customerContactRoleLabels } from "./shared/customer-contact-fields-schema";
import { useUnarchiveCustomerContact } from "./unarchive-customer-contact/unarchive-customer-contact.mutation";

type CustomerContactRowProps = {
  organizationId: string;
  contact: CustomerContact;
  /** A write on this contact is in flight. */
  pending: boolean;
};

/**
 * One person at the customer: name and role, how to reach them, and their
 * actions behind More. Archiving is reversible, so it needs no confirmation.
 */
export function CustomerContactRow({
  organizationId,
  contact,
  pending,
}: CustomerContactRowProps) {
  const [editing, setEditing] = useState(false);

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  const archive = useArchiveCustomerContact(organizationId, contact.customerId);

  const unarchive = useUnarchiveCustomerContact(
    organizationId,
    contact.customerId
  );

  return (
    <li className="group/row flex min-w-0 items-start gap-3">
      <Avatar>
        <AvatarFallback>{getInitials(contact.name)}</AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 gap-0.5 leading-tight">
        <span className="truncate font-semibold">{contact.name}</span>
        <span className="text-muted-foreground text-meta">
          {customerContactRoleLabels[contact.role]}
          {contact.archivedAt ? " · Archived" : null}
        </span>
        <span className="text-meta grid min-w-0 gap-0.5 [&_a]:truncate">
          <ContactLink kind="email" value={contact.email} />
          {contact.phone ? (
            <ContactLink kind="phone" value={contact.phone} />
          ) : null}
        </span>
        {contact.notes ? (
          <span className="text-muted-foreground text-meta wrap-break-word whitespace-pre-line">
            {contact.notes}
          </span>
        ) : null}
      </div>
      {canManageCustomers ? (
        <RowMoreMenu
          disabled={pending}
          label={`More actions for ${contact.name}`}
        >
          <DropdownMenuItem onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            Edit contact
          </DropdownMenuItem>
          {contact.archivedAt ? (
            <DropdownMenuItem
              onClick={() => unarchive.mutate({ contactId: contact.id })}
            >
              <ArchiveRestore aria-hidden="true" />
              Unarchive contact
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onClick={() => archive.mutate({ contactId: contact.id })}
              variant="destructive"
            >
              <Archive aria-hidden="true" />
              Archive contact
            </DropdownMenuItem>
          )}
        </RowMoreMenu>
      ) : null}
      <EditCustomerContactDialog
        contact={contact}
        onOpenChange={setEditing}
        open={editing}
        organizationId={organizationId}
      />
    </li>
  );
}
