import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDebounce } from "use-debounce";

import { Picker } from "@/components/app/picker";
import type { PickerOption } from "@/components/app/picker";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { CreateCustomerDialog } from "../create-customer/create-customer-dialog";
import { customersQueries } from "../customers.queries";
import type { Customer } from "../customers.types";

type CustomerSelectorProps = {
  organizationId: string;
  value: string;
  selectedCustomer?: Pick<Customer, "id" | "name" | "archivedAt">;
  onChange: (customer: Customer) => void;
  onBlur?: () => void;
  disabled?: boolean;
  invalid?: boolean;
};

type CustomerOption = PickerOption & { customer: Customer | null };

const customerLead = { icon: <Building2 /> };

export function CustomerSelector(props: CustomerSelectorProps) {
  return <ScopedCustomerSelector key={props.organizationId} {...props} />;
}

function ScopedCustomerSelector({
  organizationId,
  value,
  selectedCustomer,
  onChange,
  onBlur,
  disabled,
  invalid,
}: CustomerSelectorProps) {
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  const [debouncedSearch] = useDebounce(search.trim(), 300);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
    };
  }, []);

  const query = useInfiniteQuery(
    customersQueries.infiniteList(organizationId, debouncedSearch)
  );

  const selectedDetail = useQuery(
    customersQueries.detail(
      organizationId,
      value,
      Boolean(value) && selectedCustomer?.id !== value
    )
  );

  const selected =
    selectedCustomer?.id === value ? selectedCustomer : selectedDetail.data;

  const searching = search.trim() !== debouncedSearch;

  const options: CustomerOption[] = (searching ? [] : (query.data?.pages ?? []))
    .flatMap((page) => page.data)
    .filter(
      (customer) =>
        customer.organizationId === organizationId && !customer.archivedAt
    )
    .map((customer) => ({
      id: customer.id,
      name: customer.name,
      detail: customer.email ?? undefined,
      lead: customerLead,
      customer,
    }));

  const chosen: CustomerOption | null =
    selected && selected.id === value
      ? {
          id: selected.id,
          name: selected.name,
          lead: customerLead,
          customer: null,
        }
      : null;

  function created(customer: Customer) {
    if (alive.current && customer.organizationId === organizationId) {
      setSearch("");
      onChange(customer);
    }
  }

  return (
    <Field aria-invalid={invalid}>
      <FieldLabel htmlFor="customerId">Customer</FieldLabel>
      <Picker
        disabled={disabled}
        emptyText="No active customers found."
        error={
          query.isError
            ? {
                message: "Could not load customers.",
                onRetry: () => {
                  if (query.isFetchNextPageError) {
                    void query.fetchNextPage();
                  } else {
                    void query.refetch();
                  }
                },
              }
            : undefined
        }
        footer={
          canManageCustomers
            ? { label: "Add a new customer", onSelect: () => setCreating(true) }
            : undefined
        }
        id="customerId"
        invalid={invalid}
        loadMore={
          query.hasNextPage
            ? {
                loading: searching || query.isFetchingNextPage,
                onLoadMore: () => {
                  void query.fetchNextPage();
                },
              }
            : undefined
        }
        loading={searching || query.isPending}
        onBlur={onBlur}
        onSearchChange={setSearch}
        onValueChange={(option) => {
          if (option.customer && !searching && alive.current) {
            onChange(option.customer);
          }
        }}
        placeholder="Search company name"
        sections={[{ label: "Customers", options }]}
        size="compact"
        value={chosen}
      />
      {canManageCustomers ? (
        <CreateCustomerDialog
          onCreated={created}
          onOpenChange={setCreating}
          open={creating}
          organizationId={organizationId}
        />
      ) : null}
      {selected?.archivedAt ? (
        <p className="text-muted-foreground text-xs">
          Archived customer — existing assignment is retained.
        </p>
      ) : null}
      {selectedDetail.isError ? (
        <div className="text-destructive text-sm" role="alert">
          Could not load selected customer.{" "}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              void selectedDetail.refetch();
            }}
          >
            Retry selected customer
          </Button>
        </div>
      ) : null}
    </Field>
  );
}
