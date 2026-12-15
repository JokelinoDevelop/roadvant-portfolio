import type { MapView } from "@/components/map/place-picker.client";

import { emptyZoneFields, zoneFieldsFrom } from "../shared/zone-fields-schema";
import { ZoneForm } from "../shared/zone-form";
import type { Zone } from "../zones.types";
import { useCreateZone } from "./create-zone.mutation";
import { useUpdateZone } from "./update-zone.mutation";

type ZoneEditorProps = {
  organizationId: string;
  /** The zone to edit; null adds a new one. */
  zone: Zone | null;
  initialView: MapView;
  /** Back to the list, after a save or on Cancel. */
  onDone: (savedZoneId: string | null) => void;
};

/** Adds a zone or edits one in place of the list; a failed save keeps the draft. */
export function ZoneEditor({
  organizationId,
  zone,
  initialView,
  onDone,
}: ZoneEditorProps) {
  const create = useCreateZone(organizationId);
  const update = useUpdateZone(organizationId);
  const mutation = zone ? update : create;

  return (
    <ZoneForm
      defaultValues={zone ? zoneFieldsFrom(zone) : emptyZoneFields}
      initialView={initialView}
      onCancel={() => onDone(null)}
      organizationId={organizationId}
      pending={mutation.isPending}
      submitLabel={zone ? "Save zone" : "Create zone"}
      title={zone ? `Edit ${zone.name}` : "New zone"}
      onSubmit={async (body) => {
        try {
          const saved = await (zone
            ? update.mutateAsync({ zoneId: zone.id, body })
            : create.mutateAsync(body));

          onDone(saved.id);
        } catch {
          /* The mutation reports the error; keep the draft. */
        }
      }}
    />
  );
}
