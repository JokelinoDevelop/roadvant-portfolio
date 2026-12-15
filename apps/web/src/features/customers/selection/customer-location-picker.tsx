import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { customersQueries } from "../customers.queries";
import type { CustomerLocation } from "../customers.types";
import { CreateCustomerLocationDialog } from "../locations/create-customer-location/create-customer-location-dialog";
import { emptyCustomerLocationFields } from "../locations/shared/customer-location-fields-schema";
import type { CustomerLocationFieldsValues } from "../locations/shared/customer-location-fields-schema";
import {
  waitTimeLabel,
  windowShorterThanWait,
} from "../locations/shared/wait-time";
import { CustomerLocationCombobox } from "./customer-location-combobox";
import { SaveTypedLocation } from "./save-typed-location";
import { StopAddressCard } from "./stop-address-card";
import type { StopAddress } from "./stop-address-card";

/** Card: the picked location, collapsed. Changing: searching for another. Editing: this stop's copy, expanded. */
type PickedLocationView = "card" | "changing" | "editing";

type CustomerLocationPickerProps = {
  organizationId: string;
  customerId: string;
  /** The location the stop was picked from; empty for a typed address. */
  selectedId: string;
  /** The stop's own address, which a picked location filled. */
  address: StopAddress;
  /** The typed address as a location draft; null while it is incomplete. */
  locationDraft: CustomerLocationFieldsValues | null;
  /** Distinguishes several pickers on one form, e.g. "stop-2". */
  idPrefix: string;
  disabled: boolean;
  onPick: (location: CustomerLocation | null) => void;
  /** The stop's address fields, shown for a typed address or while editing. */
  children: ReactNode;
  /** The stop's type and planned window (wall-clock, its own zone), for the wait hint. */
  plannedStop: {
    type: "pickup" | "dropoff";
    appointmentStart: string;
    appointmentEnd: string;
  };
};

/**
 * Where a stop happens: one of the customer's locations, which fills the
 * stop's address, zone and instructions and collapses to a card, or a
 * one-off typed address that can be saved as a new location. The stop always
 * keeps its own copy, so "Edit" changes this stop only. A stop that already
 * references an archived location keeps showing it, but archived ones cannot
 * be picked again.
 */
export function CustomerLocationPicker({
  organizationId,
  customerId,
  selectedId,
  address,
  locationDraft,
  idPrefix,
  disabled,
  onPick,
  children,
  plannedStop,
}: CustomerLocationPickerProps) {
  // The view belongs to one pick: a new selection, from here or from the
  // form (a removed stop's row reused by the next), starts collapsed.
  const [viewState, setViewState] = useState<{
    locationId: string;
    view: PickedLocationView;
  }>({ locationId: selectedId, view: "card" });

  const view = viewState.locationId === selectedId ? viewState.view : "card";
  const [saving, setSaving] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  function setView(next: PickedLocationView) {
    setViewState({ locationId: selectedId, view: next });
  }

  // Archived locations are fetched only so a stop's existing one is labelled.
  const { data: locations = [] } = useQuery(
    customersQueries.locations(organizationId, customerId, true)
  );

  const { data: customer } = useQuery(
    customersQueries.detail(organizationId, customerId)
  );

  const choices = locations.filter(
    (location) => !location.archivedAt || location.id === selectedId
  );

  const selected = locations.find((location) => location.id === selectedId);
  const inputId = `${idPrefix}-customer-location`;

  function pick(location: CustomerLocation | null) {
    setViewState({ locationId: location?.id ?? "", view: "card" });
    onPick(location);
  }

  // Mounted outside the views below, so it can animate out after the save
  // it makes switches the picker to the card.
  const detailsDialog = (
    <CreateCustomerLocationDialog
      customerId={customerId}
      defaultValues={
        locationDraft ?? emptyCustomerLocationFields(address.timeZone)
      }
      onCreated={pick}
      onOpenChange={setEditingDetails}
      open={editingDetails}
      organizationId={organizationId}
      prefilled
    />
  );

  // "Type an address" after a pick keeps the location's address; offering to
  // save it again would only duplicate that location.
  const savesSomethingNew =
    canManageCustomers &&
    locationDraft !== null &&
    !choices.some((location) => sameAddress(location, address));

  /** The card, the search, or the fields, for where the stop stands. */
  function currentView() {
    // A picked stop missing a required part of its address keeps its fields
    // open, so a validation error is never hidden behind the card. Editing
    // stays open while a field is briefly empty mid-edit.
    if (selectedId && (view === "editing" || isComplete(address))) {
      if (view === "card") {
        return (
          <>
            <StopAddressCard
              address={address}
              archived={Boolean(selected?.archivedAt)}
              disabled={disabled}
              onChange={() => setView("changing")}
              onEdit={() => setView("editing")}
            />
            {selected ? (
              <WaitTimeHint location={selected} plannedStop={plannedStop} />
            ) : null}
          </>
        );
      }

      if (view === "changing") {
        return (
          <Field>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor={inputId}>Customer location</FieldLabel>
              <Button
                className="-my-1"
                disabled={disabled}
                onClick={() => setView("card")}
                size="xs"
                type="button"
                variant="ghost"
              >
                Keep {address.locationName}
              </Button>
            </div>
            <CustomerLocationCombobox
              autoFocus
              choices={choices}
              disabled={disabled}
              inputId={inputId}
              onPick={pick}
            />
          </Field>
        );
      }

      return (
        <div className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-muted-foreground text-sm">
              Editing this stop&apos;s copy of{" "}
              {selected?.name ?? "the location"}. The saved location stays as it
              is.
            </p>
            <Button
              disabled={disabled}
              onClick={() => setView("card")}
              size="xs"
              type="button"
              variant="outline"
            >
              Done
            </Button>
          </div>
          {children}
        </div>
      );
    }

    return (
      <div className="grid gap-3">
        {choices.length > 0 ? (
          <Field>
            <FieldLabel htmlFor={inputId}>Customer location</FieldLabel>
            <CustomerLocationCombobox
              autoFocus={false}
              choices={choices}
              disabled={disabled}
              inputId={inputId}
              onPick={pick}
            />
          </Field>
        ) : (
          <FieldDescription>
            No saved locations for this customer yet.
            {canManageCustomers
              ? " Type the address, then save it for next time."
              : " Type the address."}
          </FieldDescription>
        )}
        <fieldset className="grid gap-3" disabled={saving}>
          {children}
        </fieldset>
        {!selectedId && locationDraft && savesSomethingNew ? (
          <SaveTypedLocation
            customerId={customerId}
            customerName={customer?.name}
            disabled={disabled}
            draft={locationDraft}
            onEditDetails={() => setEditingDetails(true)}
            onPendingChange={setSaving}
            onSaved={pick}
            organizationId={organizationId}
          />
        ) : null}
      </div>
    );
  }

  return (
    <>
      {currentView()}
      {detailsDialog}
    </>
  );
}

/** The stop's address is exactly this location's. */
function sameAddress(location: CustomerLocation, address: StopAddress) {
  return (
    location.name === address.locationName.trim() &&
    location.street === address.street.trim() &&
    location.city === address.city.trim() &&
    (location.region ?? "") === address.region.trim() &&
    (location.postalCode ?? "") === address.postalCode.trim() &&
    location.country === address.country.trim()
  );
}

/** The parts every location has, and a stop under a driver request needs. */
function isComplete(address: StopAddress) {
  return [
    address.locationName,
    address.street,
    address.city,
    address.country,
  ].every((part) => part.trim() !== "");
}

type WaitTimeHintProps = {
  location: CustomerLocation;
  plannedStop: CustomerLocationPickerProps["plannedStop"];
};

/** The facility's usual stay for this stop type, and a note when the window is shorter. */
function WaitTimeHint({ location, plannedStop }: WaitTimeHintProps) {
  const waitTime = location.waitTimes[plannedStop.type];
  const label = waitTimeLabel(waitTime);

  if (!label) {
    return null;
  }

  const tight = windowShorterThanWait(
    { start: plannedStop.appointmentStart, end: plannedStop.appointmentEnd },
    waitTime
  );

  return (
    <p
      className={
        tight ? "text-warning-text text-sm" : "text-muted-foreground text-sm"
      }
    >
      {label} at {plannedStop.type === "pickup" ? "pickups" : "drop-offs"}
      {tight ? ". The appointment window is shorter than that." : "."}
    </p>
  );
}
