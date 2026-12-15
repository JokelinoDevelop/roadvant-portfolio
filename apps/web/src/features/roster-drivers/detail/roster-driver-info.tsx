import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import {
  FactRow,
  FactsEmpty,
  FactsLink,
  FactsList,
  FactsNote,
  FactsPanel,
  FactsSection,
} from "@/components/app/facts-panel";
import { LocationGeocodeChip } from "@/components/app/location-geocode-chip";
import { OrganizationDate } from "@/components/app/organization-time";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { EditRosterDriverDialog } from "../edit-roster-driver/edit-roster-driver-dialog";
import type { RosterDriver } from "../roster-drivers.types";
import type { RosterDriverFormSection } from "../shared/roster-driver-form";

type RosterDriverInfoProps = {
  organizationId: string;
  driver: RosterDriver;
};

/**
 * The driver's profile beside the page: equipment, contact, home base and
 * notes. Each section's Edit opens a small dialog with only its own fields.
 */
export function RosterDriverInfo({
  organizationId,
  driver,
}: RosterDriverInfoProps) {
  // The part being edited; each has its own small dialog.
  const [editing, setEditing] = useState<RosterDriverFormSection | null>(null);

  // Kept while the dialog closes, so its title does not change on the way out.
  const [lastEdited, setLastEdited] =
    useState<RosterDriverFormSection>("equipment");

  const canEdit = useOrganizationPermission({ rosterDriver: ["update"] });

  function open(section: RosterDriverFormSection) {
    setLastEdited(section);
    setEditing(section);
  }

  function edit(section: RosterDriverFormSection) {
    return canEdit ? (
      <FactsLink onClick={() => open(section)}>Edit</FactsLink>
    ) : null;
  }

  return (
    <FactsPanel aria-label="Driver properties">
      <FactsSection action={edit("equipment")} title="Equipment">
        <FactsList>
          <CopyableFact label="Truck" mono value={driver.truckNumber} />
          <CopyableFact label="Trailer" mono value={driver.trailerNumber} />
        </FactsList>
      </FactsSection>
      <FactsSection action={edit("contact")} title="Contact">
        <FactsList>
          <CopyableFact label="Phone" value={driver.phone} />
          <CopyableFact label="Email" value={driver.email} />
        </FactsList>
      </FactsSection>
      <FactsSection action={edit("homeBase")} title="Home base">
        {driver.homeBase ? (
          <div className="grid justify-items-start gap-1.5 text-sm">
            <span className="font-medium">
              {homeBaseAddress(driver.homeBase)}
            </span>
            <LocationGeocodeChip
              location={{ ...driver.homeBase, name: "Home base" }}
            />
          </div>
        ) : (
          <FactsEmpty
            detail="Where the driver starts from, for suggesting loads near them."
            onAdd={canEdit ? () => open("homeBase") : undefined}
            title="No home base"
          />
        )}
      </FactsSection>
      <FactsSection action={edit("notes")} title="Notes">
        {driver.notes ? (
          <FactsNote>{driver.notes}</FactsNote>
        ) : (
          <p className="text-muted-foreground text-sm">No notes yet.</p>
        )}
      </FactsSection>
      <p className="text-subtle-foreground px-5 py-3 text-xs">
        Added <OrganizationDate value={driver.createdAt} /> · Updated{" "}
        <OrganizationDate value={driver.updatedAt} />
      </p>
      {canEdit ? (
        <EditRosterDriverDialog
          driver={driver}
          // No key: the content unmounts when closed, so each opening already
          // starts a fresh form. Keying on the saved driver remounted the
          // dialog as the save landed and replayed its entrance.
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

/** A value people copy, with its copy button; a dash when it is not set. */
function CopyableFact({ label, value, mono = false }: CopyableFactProps) {
  return (
    <FactRow label={label} mono={mono && value !== null}>
      {value ? (
        <>
          <span className="min-w-0 truncate">{value}</span>
          <CopyButton label={label.toLowerCase()} value={value} />
        </>
      ) : (
        <span className="text-subtle-foreground font-normal">Not set</span>
      )}
    </FactRow>
  );
}

/** "12 Elm St, Columbus, OH 43215, US", leaving out what was not saved. */
function homeBaseAddress(homeBase: NonNullable<RosterDriver["homeBase"]>) {
  const regionLine = [homeBase.region, homeBase.postalCode]
    .filter(Boolean)
    .join(" ");

  return [homeBase.street, homeBase.city, regionLine, homeBase.country]
    .filter(Boolean)
    .join(", ");
}
