import type { CreateZoneDto } from "@roadvant/api-client";
import { DEFAULT_ARRIVAL_RADIUS_METERS } from "@roadvant/shared/geofence";
import { revalidateLogic } from "@tanstack/react-form";
import { Check, MapPinned } from "lucide-react";
import { useId } from "react";
import type { FormEvent, ReactNode } from "react";

import { MapLegendDot, MapPanel } from "@/components/app/map-panel";
import { errorText } from "@/components/form/arrival-area/arrival-area-fields";
import { useAppForm } from "@/components/form/hooks";
import type { MapView } from "@/components/map/place-picker.client";
import { Button } from "@/components/ui/button";
import { FieldSeparator } from "@/components/ui/field";
import { formatFeet } from "@/lib/distance-format";

import { isDrawingOutline, ZoneAreaMap } from "./zone-area-map";
import type { ZoneAreaValues } from "./zone-area-map";
import { zoneFieldsSchema, zonePayload } from "./zone-fields-schema";
import type { ZoneFieldsValues } from "./zone-fields-schema";
import {
  ZONE_KIND_ITEMS,
  zoneKindDescriptions,
  zoneKindLegendTone,
} from "./zone-kinds";
import { ZonePlaceSearch } from "./zone-place-search";

const SHAPE_ITEMS = [
  { label: "Circle", value: "circle" },
  { label: "Draw an area", value: "outline" },
] as const;

type ZoneFormProps = {
  organizationId: string;
  /** "New zone", or the zone being edited. */
  title: string;
  defaultValues: ZoneFieldsValues;
  initialView: MapView;
  pending: boolean;
  submitLabel: string;
  onSubmit: (body: CreateZoneDto) => Promise<void>;
  onCancel: () => void;
};

/**
 * Adding or editing a zone: its fields in the card on the left, and the navy
 * map on the right to place and shape it. Validity and size are checked by
 * the API when the zone is saved, in plain words ("The outline crosses itself").
 */
export function ZoneForm({
  organizationId,
  title,
  defaultValues,
  initialView,
  pending,
  submitLabel,
  onSubmit,
  onCancel,
}: ZoneFormProps) {
  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: zoneFieldsSchema },
    onSubmit: async ({ value }) => {
      await onSubmit(zonePayload(value));
    },
  });

  const placeLabelId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    void form.handleSubmit();
  }

  function chooseAnotherPlace() {
    form.setFieldValue("arrivalOutline", null);
    form.setFieldValue("center", null);
  }

  return (
    <form
      className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[25rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]"
      onSubmit={submit}
    >
      <section
        aria-label={title}
        className="bg-card text-card-foreground shadow-card flex min-h-0 flex-col rounded-2xl border"
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 className="text-base font-semibold">{title}</h2>
          <Button
            disabled={pending}
            onClick={onCancel}
            type="button"
            variant="link"
          >
            Cancel
          </Button>
        </div>
        <fieldset
          className="grid flex-1 content-start gap-5 overflow-y-auto px-5 pt-3 pb-5"
          disabled={pending}
        >
          <form.AppField
            name="name"
            children={(field) => (
              <field.TextField
                autoFocus
                label="Name"
                maxLength={120}
                placeholder="e.g. North yard"
              />
            )}
          />
          <form.Subscribe selector={(state) => state.values.kind}>
            {(kind) => (
              <form.AppField
                name="kind"
                children={(field) => (
                  <field.SegmentedField
                    description={zoneKindDescriptions[kind]}
                    disabled={pending}
                    items={ZONE_KIND_ITEMS}
                    label="Kind"
                  />
                )}
              />
            )}
          </form.Subscribe>
          <div className="grid gap-1.5">
            <span className="text-sm font-medium" id={placeLabelId}>
              Place
            </span>
            <ZonePlaceSearch
              disabled={pending}
              labelledBy={placeLabelId}
              onPick={(position) => {
                // A new place starts a new outline around it.
                form.setFieldValue("arrivalOutline", null);
                form.setFieldValue("center", position);
              }}
              organizationId={organizationId}
            />
            <p className="text-muted-foreground text-meta">
              Or click the place on the map.
            </p>
          </div>
          <form.AppField
            name="arrivalKind"
            children={(field) => (
              <field.SegmentedField
                disabled={pending}
                items={SHAPE_ITEMS}
                label="Shape"
              />
            )}
          />
          <form.Subscribe selector={(state) => state.values}>
            {(values) => (
              <>
                {values.arrivalKind === "circle" ? (
                  <form.AppField
                    name="arrivalRadius"
                    children={(field) => (
                      <field.TextField
                        // People here think in feet; the radius is kept in
                        // meters, so the field says what that comes to.
                        description={`About ${formatFeet(radiusMetersOf(values.arrivalRadius))}`}
                        iconRight={
                          <span className="text-muted-foreground">meters</span>
                        }
                        inputMode="numeric"
                        label="Radius"
                        placeholder={String(DEFAULT_ARRIVAL_RADIUS_METERS)}
                      />
                    )}
                  />
                ) : null}
                {isDrawingOutline(values) ? (
                  <Button
                    className="justify-self-start"
                    disabled={pending}
                    onClick={chooseAnotherPlace}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <MapPinned aria-hidden="true" />
                    Choose another place
                  </Button>
                ) : null}
              </>
            )}
          </form.Subscribe>
          <form.Subscribe
            selector={(state) =>
              [
                errorText(state.fieldMeta.center?.errors[0]),
                errorText(state.fieldMeta.arrivalOutline?.errors[0]),
              ].filter((error) => error !== null)
            }
          >
            {(errors) =>
              errors.map((error) => (
                <p
                  className="text-destructive-text text-control"
                  key={error}
                  role="alert"
                >
                  {error}
                </p>
              ))
            }
          </form.Subscribe>
          <FieldSeparator />
          <form.AppField
            name="notifyOnEnter"
            children={(field) => (
              <field.SwitchField
                description="After the truck has been inside for a minute."
                label="Tell us when a truck enters"
              />
            )}
          />
          <form.AppField
            name="notifyOnExit"
            children={(field) => (
              <field.SwitchField label="Tell us when a truck leaves" />
            )}
          />
        </fieldset>
        <div className="bg-wash flex flex-wrap items-center gap-3 rounded-b-2xl border-t px-5 py-3">
          {/* The map says what to do next under itself; while an outline is
              drawn it has no footer, so the hint moves here. */}
          <form.Subscribe
            selector={(state) =>
              isDrawingOutline(state.values) ? zoneAreaHint(state.values) : null
            }
          >
            {(hint) => (
              <p className="text-muted-foreground text-meta mr-auto">{hint}</p>
            )}
          </form.Subscribe>
          <form.AppForm>
            <form.Subscribe selector={(state) => state.isDefaultValue}>
              {(isDefaultValue) => (
                <form.SubmitButton disabled={pending || isDefaultValue}>
                  <Check aria-hidden="true" />
                  {submitLabel}
                </form.SubmitButton>
              )}
            </form.Subscribe>
          </form.AppForm>
        </div>
      </section>

      <form.Subscribe
        selector={(state) => ({
          kind: state.values.kind,
          area: {
            arrivalKind: state.values.arrivalKind,
            arrivalRadius: state.values.arrivalRadius,
            arrivalOutline: state.values.arrivalOutline,
            center: state.values.center,
          },
        })}
      >
        {({ kind, area }) => (
          <ZoneFormMap
            area={area}
            kindTone={zoneKindLegendTone[kind]}
            title={title}
          >
            <ZoneAreaMap
              disabled={pending}
              initialView={initialView}
              onCenterChange={(center) => form.setFieldValue("center", center)}
              onOutlineChange={(outline) =>
                form.setFieldValue("arrivalOutline", outline)
              }
              values={area}
            />
          </ZoneFormMap>
        )}
      </form.Subscribe>
    </form>
  );
}

type ZoneFormMapProps = {
  title: string;
  area: ZoneAreaValues;
  kindTone: (typeof zoneKindLegendTone)[keyof typeof zoneKindLegendTone];
  children: ReactNode;
};

/** The navy panel the zone is shaped in: what is being drawn, and how. */
function ZoneFormMap({ title, area, kindTone, children }: ZoneFormMapProps) {
  return (
    <MapPanel
      className="min-h-[560px] lg:min-h-0"
      footer={
        // On the left, where the board's map keeps its footer text: the
        // bottom right corner holds the attribution and floating buttons.
        isDrawingOutline(area) ? null : (
          <span className="min-w-0">{zoneAreaHint(area)}</span>
        )
      }
      legend={
        <>
          <b>{title}</b>
          <span className="inline-flex items-center gap-1.5">
            <MapLegendDot tone={kindTone} />
            {area.arrivalKind === "circle"
              ? `${formatFeet(radiusMetersOf(area.arrivalRadius))} radius`
              : "Drawn area"}
          </span>
        </>
      }
    >
      <div className="absolute inset-0">{children}</div>
    </MapPanel>
  );
}

/** The radius typed, or the default a blank field means. */
function radiusMetersOf(arrivalRadius: string) {
  const meters = Number(arrivalRadius);

  return arrivalRadius.trim() !== "" && Number.isFinite(meters) && meters > 0
    ? meters
    : DEFAULT_ARRIVAL_RADIUS_METERS;
}

/** What to do on the map next: under the map, or in the card's footer. */
function zoneAreaHint(values: ZoneAreaValues) {
  if (values.center === null) {
    return values.arrivalKind === "circle"
      ? "Search an address, or click the map where the zone's center is"
      : "Search an address or click the map where the zone is, then draw its outline";
  }

  return values.arrivalKind === "circle"
    ? "Drag the pin, or click elsewhere to move the center"
    : "Draw the outline on the map";
}
