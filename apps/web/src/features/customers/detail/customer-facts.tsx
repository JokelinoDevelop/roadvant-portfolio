import { UsersRound } from "lucide-react";
import { useState } from "react";

import {
  FactRow,
  FactsEmpty,
  FactsLink,
  FactsLinkRow,
  FactsList,
  FactsNote,
  FactsPanel,
  FactsSection,
} from "@/components/app/facts-panel";
import { OrganizationDate } from "@/components/app/organization-time";
import { Badge } from "@/components/ui/badge";
import { formatMinutes } from "@/features/deliveries/accessorials/accessorial-format";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { formatMoney } from "@/lib/money";

import { CustomerContactsFacts } from "../contacts/customer-contacts-facts";
import type { Customer } from "../customers.types";
import { EditCustomerTeamsDialog } from "../edit-customer-teams/edit-customer-teams-dialog";
import { EditCustomerDialog } from "../edit-customer/edit-customer-dialog";
import { ContactLink } from "../shared/contact-link";
import type { CustomerFormSection } from "../shared/customer-form";
import { useDefaultCurrency } from "../shared/use-default-currency";

type CustomerFactsProps = {
  organizationId: string;
  customer: Customer;
};

/**
 * The customer's facts beside its page: the people there, who in the
 * organization can see it, how to reach and bill it, the detention rule and
 * notes. Each section's Edit opens a small dialog with only its own fields;
 * Change opens its teams.
 */
export function CustomerFacts({
  organizationId,
  customer,
}: CustomerFactsProps) {
  // The part being edited; each has its own small dialog.
  const [editing, setEditing] = useState<CustomerFormSection | null>(null);

  // Kept while the dialog closes, so its title does not change on the way out.
  const [lastEdited, setLastEdited] = useState<CustomerFormSection>("company");
  const [editingTeams, setEditingTeams] = useState(false);

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  const canManageTeams = useOrganizationPermission({ team: ["update"] });

  // Detention is charged in the organization's accessorial currency.
  const detentionCurrency = useDefaultCurrency(organizationId);

  function open(section: CustomerFormSection) {
    setLastEdited(section);
    setEditing(section);
  }

  function edit(section: CustomerFormSection) {
    return canManageCustomers ? (
      <FactsLink onClick={() => open(section)}>Edit</FactsLink>
    ) : null;
  }

  return (
    <FactsPanel aria-label="Customer properties">
      <CustomerContactsFacts
        customer={customer}
        organizationId={organizationId}
      />
      <FactsSection
        action={
          canManageTeams ? (
            <FactsLink
              aria-label="Change teams"
              onClick={() => setEditingTeams(true)}
            >
              Change
            </FactsLink>
          ) : null
        }
        title="Who can see this customer"
      >
        <FactsLinkRow
          detail={
            customer.teams.length === 0
              ? "Hidden from team-only members"
              : "And everyone who sees every customer"
          }
          icon={<UsersRound />}
          title={
            customer.teams.length === 0 ? (
              "No team"
            ) : (
              <span className="flex flex-wrap gap-1 py-0.5">
                {customer.teams.map((team) => (
                  <Badge key={team.id} variant="outline-muted">
                    {team.name}
                  </Badge>
                ))}
              </span>
            )
          }
        />
      </FactsSection>
      <FactsSection action={edit("company")} title="Company">
        <CompanyFacts
          customer={customer}
          onAdd={canManageCustomers ? () => open("company") : undefined}
        />
      </FactsSection>
      <FactsSection action={edit("billing")} title="Billing">
        <BillingFacts
          customer={customer}
          onAdd={canManageCustomers ? () => open("billing") : undefined}
        />
      </FactsSection>
      <FactsSection action={edit("detention")} title="Detention charged">
        <FactsList>
          <FactRow label="Free time">
            {customer.detentionFreeMinutes === null ? (
              <NotSet>Organization default</NotSet>
            ) : (
              formatMinutes(customer.detentionFreeMinutes)
            )}
          </FactRow>
          <FactRow label="Hourly rate">
            {customer.detentionRateCents === null ? (
              <NotSet>Organization default</NotSet>
            ) : (
              `${formatMoney(customer.detentionRateCents, detentionCurrency)} per hour`
            )}
          </FactRow>
        </FactsList>
      </FactsSection>
      <FactsSection action={edit("notes")} title="Notes">
        {customer.notes ? (
          <FactsNote>{customer.notes}</FactsNote>
        ) : (
          <p className="text-muted-foreground text-sm">No notes yet.</p>
        )}
      </FactsSection>
      <p className="text-subtle-foreground px-5 py-3 text-xs">
        Added <OrganizationDate value={customer.createdAt} /> · Updated{" "}
        <OrganizationDate value={customer.updatedAt} />
      </p>
      {canManageCustomers ? (
        <EditCustomerDialog
          customer={customer}
          // No key: the content unmounts when closed, so each opening already
          // starts a fresh form. Keying on the saved customer would remount
          // the dialog as the save lands and replay its entrance.
          onOpenChange={(next) => {
            if (!next) {
              setEditing(null);
            }
          }}
          open={editing !== null}
          organizationId={organizationId}
          section={lastEdited}
        />
      ) : null}
      {canManageTeams ? (
        <EditCustomerTeamsDialog
          customer={customer}
          onOpenChange={setEditingTeams}
          open={editingTeams}
          organizationId={organizationId}
        />
      ) : null}
    </FactsPanel>
  );
}

type SectionFactsProps = {
  customer: Customer;
  /** Starts filling the section in; absent for a role that cannot edit. */
  onAdd?: () => void;
};

/** The company's own email and phone, apart from the people there. */
function CompanyFacts({ customer, onAdd }: SectionFactsProps) {
  return customer.email || customer.phone ? (
    <FactsList>
      <FactRow label="Email">
        {customer.email ? (
          <ContactLink kind="email" value={customer.email} />
        ) : (
          <NotSet />
        )}
      </FactRow>
      <FactRow label="Phone">
        {customer.phone ? (
          <ContactLink kind="phone" value={customer.phone} />
        ) : (
          <NotSet />
        )}
      </FactRow>
    </FactsList>
  ) : (
    <FactsEmpty
      detail="The company's main email and phone."
      onAdd={onAdd}
      title="No email or phone"
    />
  );
}

function BillingFacts({ customer, onAdd }: SectionFactsProps) {
  const hasBilling =
    customer.paymentTermsDays !== null ||
    customer.creditLimitCents !== null ||
    customer.billingAddress !== null;

  return hasBilling ? (
    <FactsList>
      <FactRow label="Terms">
        {customer.paymentTermsDays === null ? (
          <NotSet>Not agreed</NotSet>
        ) : (
          `Net ${customer.paymentTermsDays}`
        )}
      </FactRow>
      <FactRow label="Credit limit">
        {customer.creditLimitCents === null ||
        customer.creditLimitCurrency === null ? (
          <NotSet />
        ) : (
          formatMoney(customer.creditLimitCents, customer.creditLimitCurrency)
        )}
      </FactRow>
      <FactRow label="Address">
        {customer.billingAddress ? (
          <span className="whitespace-pre-line">{customer.billingAddress}</span>
        ) : (
          <NotSet />
        )}
      </FactRow>
    </FactsList>
  ) : (
    <FactsEmpty
      detail="Payment terms, a credit limit and where invoices go."
      onAdd={onAdd}
      title="No billing details"
    />
  );
}

type NotSetProps = { children?: string };

/** A fact with no value, or the default that applies instead. */
function NotSet({ children = "Not set" }: NotSetProps) {
  return <span className="text-muted-foreground font-normal">{children}</span>;
}
