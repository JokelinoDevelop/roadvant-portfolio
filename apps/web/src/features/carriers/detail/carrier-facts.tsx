import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import {
  FactRow,
  FactsLink,
  FactsList,
  FactsNote,
  FactsPanel,
  FactsSection,
} from "@/components/app/facts-panel";
import { OrganizationDate } from "@/components/app/organization-time";
import { formatMinutes } from "@/features/deliveries/accessorials/accessorial-format";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { formatMoney } from "@/lib/money";

import type { Carrier } from "../carriers.types";
import { EditCarrierDialog } from "../edit-carrier/edit-carrier-dialog";
import type { CarrierFormSection } from "../shared/carrier-form";

type CarrierFactsProps = {
  organizationId: string;
  carrier: Carrier;
};

/**
 * The carrier's facts beside its page: authority numbers, who to call, its
 * detention terms and notes. Each section's Edit opens a small dialog with
 * only its own fields.
 */
export function CarrierFacts({ organizationId, carrier }: CarrierFactsProps) {
  // The part being edited; each has its own small dialog.
  const [editing, setEditing] = useState<CarrierFormSection | null>(null);

  // Kept while the dialog closes, so its title does not change on the way out.
  const [lastEdited, setLastEdited] = useState<CarrierFormSection>("authority");

  const canEdit = useOrganizationPermission({ carrier: ["update"] });

  // Detention terms are carrier pay; the API leaves them out for other roles.
  const canReadRates = useOrganizationPermission({ rate: ["read"] });
  const canSetTerms = useOrganizationPermission({ rate: ["update"] });

  function edit(section: CarrierFormSection, allowed = canEdit) {
    return allowed ? (
      <FactsLink
        onClick={() => {
          setLastEdited(section);
          setEditing(section);
        }}
      >
        Edit
      </FactsLink>
    ) : null;
  }

  return (
    <FactsPanel aria-label="Carrier properties">
      <FactsSection action={edit("authority")} title="Authority">
        <FactsList>
          <CopyableFact label="MC" mono value={carrier.mcNumber} />
          <CopyableFact label="DOT" mono value={carrier.dotNumber} />
        </FactsList>
      </FactsSection>
      <FactsSection action={edit("contact")} title="Contact">
        <FactsList>
          <FactRow label="Name">{carrier.contactName ?? <NotSet />}</FactRow>
          <CopyableFact label="Phone" value={carrier.contactPhone} />
          <CopyableFact label="Email" value={carrier.contactEmail} />
          <CopyableFact label="Dispatch" value={carrier.dispatchEmail} />
        </FactsList>
      </FactsSection>
      {canReadRates ? (
        <FactsSection
          action={edit("terms", canEdit && canSetTerms)}
          title="Detention terms"
        >
          <FactsList>
            <FactRow label="Free time">
              {carrier.detentionFreeMinutes === null ? (
                <NotSet>Same as the customer</NotSet>
              ) : (
                formatMinutes(carrier.detentionFreeMinutes)
              )}
            </FactRow>
            <FactRow label="Hourly rate">
              {carrier.detentionRateCents === null ? (
                <NotSet>Same as the customer</NotSet>
              ) : (
                `${formatMoney(carrier.detentionRateCents, "USD")} per hour`
              )}
            </FactRow>
          </FactsList>
        </FactsSection>
      ) : null}
      <FactsSection action={edit("notes")} title="Notes">
        {carrier.notes ? (
          <FactsNote>{carrier.notes}</FactsNote>
        ) : (
          <p className="text-muted-foreground text-sm">No notes yet.</p>
        )}
      </FactsSection>
      <p className="text-subtle-foreground flex flex-wrap gap-x-4 gap-y-1 px-5 py-3 text-xs">
        <span>
          Added <OrganizationDate value={carrier.createdAt} />
        </span>
        <span>
          Updated <OrganizationDate value={carrier.updatedAt} />
        </span>
      </p>
      {canEdit ? (
        <EditCarrierDialog
          carrier={carrier}
          // No key: the content unmounts when closed, so each opening already
          // starts a fresh form.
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
    </FactsPanel>
  );
}

type CopyableFactProps = {
  label: string;
  value: string | null;
  mono?: boolean;
};

/** A value people copy, with its copy button. */
function CopyableFact({ label, value, mono = false }: CopyableFactProps) {
  return (
    <FactRow label={label} mono={mono && value !== null}>
      {value ? (
        <>
          <span className="min-w-0 truncate">{value}</span>
          <CopyButton label={label.toLowerCase()} value={value} />
        </>
      ) : (
        <NotSet />
      )}
    </FactRow>
  );
}

type NotSetProps = { children?: string };

/** A fact with no value, or what applies instead. */
function NotSet({ children = "Not set" }: NotSetProps) {
  return <span className="text-muted-foreground font-normal">{children}</span>;
}
