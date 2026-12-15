import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Building2, History } from "lucide-react";
import { useState } from "react";
import { useDebounce } from "use-debounce";

import { Picker } from "@/components/app/picker";
import type { PickerOption } from "@/components/app/picker";
import { CreateCustomerDialog } from "@/features/customers/create-customer/create-customer-dialog";
import { customersQueries } from "@/features/customers/customers.queries";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { deliveryPlanningQueries } from "./delivery-planning.queries";
import type { PickedRecord } from "./picked-record";

type CustomerPickerProps = {
  organizationId: string;
  customer: PickedRecord | null;
  onChange: (customer: PickedRecord) => void;
  invalid: boolean;
  labelledBy: string;
  /** The field's error, when it has one. */
  describedBy?: string;
};

const customerLead = { icon: <Building2 /> };

/** Who the load is for: a searchable list of active customers, or a new one. */
export function CustomerPicker({
  organizationId,
  customer,
  onChange,
  invalid,
  labelledBy,
  describedBy,
}: CustomerPickerProps) {
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [debouncedSearch] = useDebounce(search.trim(), 250);

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  const query = useInfiniteQuery(
    customersQueries.infiniteList(organizationId, debouncedSearch)
  );

  const recent = useQuery(
    deliveryPlanningQueries.recentCustomers(organizationId)
  );

  const recentOptions: PickerOption[] = search.trim()
    ? []
    : (recent.data ?? []).map(({ id, name }) => ({
        id,
        name,
        lead: { icon: <History /> },
      }));

  const recentIds = new Set(recentOptions.map((option) => option.id));

  const options: PickerOption[] = (query.data?.pages ?? [])
    .flatMap((page) => page.data)
    .filter((item) => !item.archivedAt && !recentIds.has(item.id))
    .map((item) => ({
      id: item.id,
      name: item.name,
      detail: item.email ?? undefined,
      lead: customerLead,
    }));

  return (
    <>
      <Picker
        aria-describedby={describedBy}
        aria-labelledby={labelledBy}
        emptyText="No active customers found."
        error={
          query.isError
            ? {
                message: "Could not load the list. Try again.",
                onRetry: () => {
                  void query.refetch();
                },
              }
            : undefined
        }
        footer={
          canManageCustomers
            ? { label: "Add a new customer", onSelect: () => setCreating(true) }
            : undefined
        }
        invalid={invalid}
        loadMore={
          query.hasNextPage
            ? {
                loading: query.isFetchingNextPage,
                onLoadMore: () => {
                  void query.fetchNextPage();
                },
              }
            : undefined
        }
        loading={query.isPending}
        onSearchChange={setSearch}
        onValueChange={(option) =>
          onChange({ id: option.id, name: option.name })
        }
        openBelow
        placeholder="Search customers…"
        sections={[
          { label: "Recent customers", options: recentOptions },
          { label: "Customers", options },
        ]}
        size="compact"
        value={
          customer
            ? { id: customer.id, name: customer.name, lead: customerLead }
            : null
        }
      />
      {canManageCustomers ? (
        <CreateCustomerDialog
          onCreated={(created) => {
            if (created.organizationId === organizationId) {
              onChange({ id: created.id, name: created.name });
            }
          }}
          onOpenChange={setCreating}
          open={creating}
          organizationId={organizationId}
        />
      ) : null}
    </>
  );
}
