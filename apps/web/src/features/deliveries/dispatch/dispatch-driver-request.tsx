import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useId, useState } from "react";
import { z } from "zod";

import { AppButton } from "@/components/app/app-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { carriersQueries } from "@/features/carriers/carriers.queries";
import type { CarrierDriver } from "@/features/carriers/carriers.types";
import { cn } from "@/lib/utils";

import type { DeliveryListItem } from "../deliveries.types";
import { requestExpiryChoices } from "../driver-request/send-driver-request-form.options";
import type { RequestExpiryChoice } from "../driver-request/send-driver-request-form.options";
import { useSendDriverRequest } from "../driver-request/send-driver-request.mutation";
import {
  DriverCardBody,
  DriverCardButtons,
  DriverCardFooter,
  DriverCardHeader,
} from "./dispatch-driver-card";

/** The choice that asks the typed email instead of a saved driver. */
const TYPED_EMAIL = "typed-email";

const emailSchema = z.email();

type RequestDriverProps = {
  row: DeliveryListItem;
  organizationId: string;
  /** Back to the step before; null when the card opened here. */
  onBack: (() => void) | null;
  onCancel: () => void;
  onDone: () => void;
};

/**
 * Asks a driver who has to accept: one of the carrier's saved drivers, or
 * anyone by email. The offer expires, so an unanswered one comes back to
 * the office. Sending is the confirmation.
 */
export function RequestDriver({
  row,
  organizationId,
  onBack,
  onCancel,
  onDone,
}: RequestDriverProps) {
  const id = useId();
  const { carrier } = row;
  // A saved driver's id, or "" while the typed email is who gets asked.
  const [choice, setChoice] = useState("");
  // One field: it narrows the saved drivers, and a full email asks anyone.
  const [query, setQuery] = useState("");
  // An offer nobody answers should come back to the office the same shift.
  const [expiry, setExpiry] = useState<RequestExpiryChoice>("2h");
  const send = useSendDriverRequest(organizationId, row.id);

  const saved = useQuery(
    carriersQueries.drivers(organizationId, carrier?.id ?? "")
  );

  const drivers = (saved.data ?? []).filter((driver) => !driver.archivedAt);
  const loading = carrier !== null && saved.isPending;
  const typed = query.trim();

  const email = choice
    ? (drivers.find((driver) => driver.id === choice)?.email ?? "")
    : typed;

  async function handleSend() {
    try {
      await send.mutateAsync({ email, expiry, rosterDriverId: "" });
      onDone();
    } catch {
      // The mutation owns the toast. The choice stays for another try.
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void handleSend();
      }}
    >
      <DriverCardHeader
        detail={
          <>
            <span className="font-mono">{row.loadNumber}</span> ·{" "}
            {carrier ? carrier.name : "Someone outside your drivers"}
          </>
        }
        disabled={send.isPending}
        onBack={onBack}
        title="Send driver request"
      />
      <DriverCardBody>
        {loading ? <Skeleton className="h-24" /> : null}
        {drivers.length > 0 ? (
          <SavedDriverChooser
            carrierName={carrier?.name ?? "Carrier"}
            choice={choice}
            disabled={send.isPending}
            drivers={drivers}
            id={id}
            onChoice={setChoice}
            onQuery={setQuery}
            query={query}
          />
        ) : null}
        {drivers.length === 0 && !loading ? (
          <label className="grid gap-1.5" htmlFor={`${id}-email`}>
            <span className="text-xs font-medium">Driver email</span>
            <Input
              // The card asked for it: an email is the only thing to give here.
              // oxlint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
              disabled={send.isPending}
              id={`${id}-email`}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="driver@example.com"
              type="email"
              value={query}
            />
          </label>
        ) : null}
        <ExpiryField
          disabled={send.isPending}
          id={`${id}-expiry`}
          onChange={setExpiry}
          value={expiry}
        />
      </DriverCardBody>
      <DriverCardFooter>
        <p className="text-muted-foreground text-xs text-pretty">
          They get an email with the load, and it is theirs once they accept.
        </p>
        <DriverCardButtons>
          <Button
            disabled={send.isPending}
            onClick={onCancel}
            size="sm"
            type="button"
            variant="outline"
          >
            Cancel
          </Button>
          <AppButton
            disabled={!emailSchema.safeParse(email).success}
            isLoading={send.isPending}
            size="sm"
            type="submit"
          >
            Send request
          </AppButton>
        </DriverCardButtons>
      </DriverCardFooter>
    </form>
  );
}

type DriverChoiceProps = {
  id: string;
  value: string;
  label: string;
  detail: string;
  selected: boolean;
};

function DriverChoice({
  id,
  value,
  label,
  detail,
  selected,
}: DriverChoiceProps) {
  return (
    <label
      className={cn(
        "hover:bg-muted/60 flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors",
        selected && "bg-selected hover:bg-selected"
      )}
      htmlFor={id}
    >
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate text-sm font-medium">{label}</span>
        <span className="text-muted-foreground truncate text-xs">{detail}</span>
      </span>
      <RadioGroupItem id={id} value={value} />
    </label>
  );
}

type SavedDriverChooserProps = {
  id: string;
  carrierName: string;
  drivers: CarrierDriver[];
  /** A saved driver's id, or "" while the typed email is who gets asked. */
  choice: string;
  query: string;
  disabled: boolean;
  onChoice: (choice: string) => void;
  onQuery: (query: string) => void;
};

/**
 * The carrier's saved drivers under one field: typing narrows them, and a
 * full email nobody saved becomes someone new to ask.
 */
function SavedDriverChooser({
  id,
  carrierName,
  drivers,
  choice,
  query,
  disabled,
  onChoice,
  onQuery,
}: SavedDriverChooserProps) {
  const typed = query.trim();
  const needle = typed.toLowerCase();

  const shown = needle
    ? drivers.filter(
        (driver) =>
          driver.name.toLowerCase().includes(needle) ||
          driver.email.toLowerCase().includes(needle)
      )
    : drivers;

  const typedIsNew =
    emailSchema.safeParse(typed).success &&
    !drivers.some((driver) => driver.email.toLowerCase() === needle);

  const selected = choice || (typedIsNew ? TYPED_EMAIL : null);

  return (
    <>
      <InputGroup>
        <InputGroupInput
          aria-label="Search drivers or type an email"
          disabled={disabled}
          onChange={(event) => {
            onQuery(event.target.value);
            onChoice("");
          }}
          placeholder="Search drivers or type an email"
          value={query}
        />
        <InputGroupAddon align="inline-start">
          <Search aria-hidden="true" />
        </InputGroupAddon>
      </InputGroup>
      {shown.length > 0 || typedIsNew ? (
        <RadioGroup
          aria-label={`${carrierName}'s drivers`}
          // The list variant clips its corners; scrolling has to win.
          className="max-h-52 overflow-y-auto!"
          disabled={disabled}
          onValueChange={(next) =>
            onChoice(next === TYPED_EMAIL ? "" : String(next))
          }
          value={selected}
          variant="list"
        >
          {shown.map((driver) => (
            <DriverChoice
              detail={driver.email}
              id={`${id}-${driver.id}`}
              key={driver.id}
              label={driver.name}
              selected={choice === driver.id}
              value={driver.id}
            />
          ))}
          {typedIsNew ? (
            <DriverChoice
              detail="Not one of the saved drivers"
              id={`${id}-typed`}
              label={typed}
              selected={choice === ""}
              value={TYPED_EMAIL}
            />
          ) : null}
        </RadioGroup>
      ) : (
        <NoMatch typed={typed} />
      )}
    </>
  );
}

type NoMatchProps = { typed: string };

function NoMatch({ typed }: NoMatchProps) {
  return (
    <p className="text-muted-foreground rounded-lg border px-3 py-5 text-center text-xs text-pretty">
      No saved driver matches “{typed}”. Type their full email to ask them
      anyway.
    </p>
  );
}

type ExpiryFieldProps = {
  id: string;
  value: RequestExpiryChoice;
  disabled: boolean;
  onChange: (value: RequestExpiryChoice) => void;
};

/** How long the offer stays open before it comes back to the office. */
function ExpiryField({ id, value, disabled, onChange }: ExpiryFieldProps) {
  return (
    <label className="grid gap-1.5" htmlFor={id}>
      <span className="text-xs font-medium">Offer expires</span>
      <Select
        disabled={disabled}
        items={requestExpiryChoices}
        onValueChange={(next) => {
          if (next !== null) {
            onChange(next);
          }
        }}
        value={value}
      >
        <SelectTrigger className="w-full" id={id} size="sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {requestExpiryChoices.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}
