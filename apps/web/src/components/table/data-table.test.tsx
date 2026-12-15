import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DataTable } from "./data-table";
import { selectionColumn } from "./selection-column";

type Person = { id: string; name: string };

const people: Person[] = [
  { id: "1", name: "Maya Patel" },
  { id: "2", name: "Ray Holt" },
];

const columns: ColumnDef<Person>[] = [
  selectionColumn(),
  { accessorKey: "name", header: "Name" },
];

type PeopleTableProps = { onOpen: (person: Person) => void };

function PeopleTable({ onOpen }: PeopleTableProps) {
  const table = useReactTable({
    columns,
    data: people,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (person) => person.id,
  });

  return <DataTable onRowClick={onOpen} table={table} />;
}

describe("DataTable rows that open on click", () => {
  it("selects a row from its checkbox without opening it, and opens it from its text", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn<(person: Person) => void>();
    render(<PeopleTable onOpen={onOpen} />);

    const [, firstRow] = screen.getAllByRole("checkbox", {
      name: /Select/u,
    });

    if (!firstRow) {
      throw new Error("The first row has no checkbox");
    }

    await user.click(firstRow);

    expect(firstRow).toBeChecked();
    expect(onOpen).not.toHaveBeenCalled();

    await user.click(screen.getByText("Ray Holt"));

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(people[1]);
  });
});
