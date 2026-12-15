import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  isNotNull,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  carrierDrivers,
  carriers,
  customerContacts,
  customerLocations,
  customers,
  deliveries,
  deliveryAccessorials,
  deliveryStops,
  organizationExports,
  stopVisits,
  organizationZones,
  zoneVisits,
  organizations,
  rosterDrivers,
  teamCustomers,
  teamMembers,
  teams,
  users,
} from "@/core/database/schemas";

import { csvValueSchema } from "./csv";
import type { CsvRow } from "./csv";

/**
 * Columns left out of an export: references to people's accounts (only names
 * already on the records go out) and internal storage keys.
 */
function isExportedColumn(name: string) {
  return (
    !name.endsWith("By") &&
    name !== "storageKey" &&
    name !== "objectKey" &&
    // Derived from latitude and longitude, which are exported.
    name !== "geoPosition"
  );
}

/** PostGIS shapes go out as GeoJSON text, readable outside Roadvant. */
const GEOGRAPHY_COLUMNS = new Set(["arrivalOutline", "area"]);

function exportedColumns(table: PgTable): Record<string, PgColumn | SQL> {
  return Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([name]) => isExportedColumn(name))
      .map(([name, column]) => [
        name,
        GEOGRAPHY_COLUMNS.has(name)
          ? sql<string | null>`ST_AsGeoJSON(${column})`
          : column,
      ])
  );
}

const exportRowsSchema = z.array(z.record(z.string(), csvValueSchema));

/** One CSV file: its name, its columns and its rows. */
export type ExportFile = {
  fileName: string;
  columns: string[];
  rows: CsvRow[];
};

/** An organization's export records, and the records it exports. */
@Injectable()
export class OrganizationExportRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Starts an export; `undefined` when one is already pending. */
  async insertPending(organizationId: string, requestedBy: string) {
    const [created] = await this.txHost.tx
      .insert(organizationExports)
      .values({ organizationId, requestedBy })
      .onConflictDoNothing()
      .returning({ id: organizationExports.id });

    return created;
  }

  findLatest(organizationId: string) {
    return this.txHost.tx
      .select({
        id: organizationExports.id,
        status: organizationExports.status,
        byteSize: organizationExports.byteSize,
        createdAt: organizationExports.createdAt,
        completedAt: organizationExports.completedAt,
        expiresAt: organizationExports.expiresAt,
      })
      .from(organizationExports)
      .where(eq(organizationExports.organizationId, organizationId))
      .orderBy(desc(organizationExports.createdAt))
      .limit(1)
      .then(([latest]) => latest);
  }

  async findById(organizationId: string, exportId: string) {
    const [found] = await this.txHost.tx
      .select({
        id: organizationExports.id,
        organizationId: organizationExports.organizationId,
        requestedBy: organizationExports.requestedBy,
        status: organizationExports.status,
        storageKey: organizationExports.storageKey,
        expiresAt: organizationExports.expiresAt,
      })
      .from(organizationExports)
      .where(
        and(
          eq(organizationExports.organizationId, organizationId),
          eq(organizationExports.id, exportId)
        )
      );

    return found;
  }

  /** A pending export by id alone, for the worker. */
  async findPending(exportId: string) {
    const [pending] = await this.txHost.tx
      .select({
        id: organizationExports.id,
        organizationId: organizationExports.organizationId,
        requestedBy: organizationExports.requestedBy,
      })
      .from(organizationExports)
      .where(
        and(
          eq(organizationExports.id, exportId),
          eq(organizationExports.status, "pending")
        )
      );

    return pending;
  }

  /** Who asked for the export, to tell them it is ready. */
  async findRequesterContact(exportId: string) {
    const [contact] = await this.txHost.tx
      .select({ email: users.email, organizationName: organizations.name })
      .from(organizationExports)
      .innerJoin(users, eq(users.id, organizationExports.requestedBy))
      .innerJoin(
        organizations,
        eq(organizations.id, organizationExports.organizationId)
      )
      .where(
        and(
          eq(organizationExports.id, exportId),
          isNull(users.deletionRequestedAt)
        )
      );

    return contact;
  }

  async findPendingIds() {
    const rows = await this.txHost.tx
      .select({ id: organizationExports.id })
      .from(organizationExports)
      .where(eq(organizationExports.status, "pending"));

    return rows.map((row) => row.id);
  }

  /** False when the export is gone (its organization was erased meanwhile). */
  async markReady(
    exportId: string,
    file: { storageKey: string; byteSize: number; expiresAt: Date }
  ) {
    const updated = await this.txHost.tx
      .update(organizationExports)
      .set({ ...file, status: "ready", completedAt: new Date() })
      .where(
        and(
          eq(organizationExports.id, exportId),
          eq(organizationExports.status, "pending")
        )
      )
      .returning({ id: organizationExports.id });

    return updated.length > 0;
  }

  async markFailed(exportId: string) {
    await this.txHost.tx
      .update(organizationExports)
      .set({ status: "failed", completedAt: new Date() })
      .where(
        and(
          eq(organizationExports.id, exportId),
          eq(organizationExports.status, "pending")
        )
      );
  }

  /** Ready exports whose file has passed its expiry. */
  findExpired(now: Date, limit: number) {
    return this.txHost.tx
      .select({
        id: organizationExports.id,
        storageKey: organizationExports.storageKey,
      })
      .from(organizationExports)
      .where(
        and(
          isNotNull(organizationExports.expiresAt),
          lte(organizationExports.expiresAt, now)
        )
      )
      .orderBy(asc(organizationExports.expiresAt))
      .limit(limit);
  }

  async deleteById(exportId: string) {
    await this.txHost.tx
      .delete(organizationExports)
      .where(eq(organizationExports.id, exportId));
  }

  /** Every file an export contains, read for one organization. */
  async readExportFiles(organizationId: string): Promise<ExportFile[]> {
    const scoped = [
      { fileName: "customers.csv", table: customers },
      { fileName: "customer-locations.csv", table: customerLocations },
      { fileName: "customer-contacts.csv", table: customerContacts },
      { fileName: "carriers.csv", table: carriers },
      { fileName: "carrier-drivers.csv", table: carrierDrivers },
      { fileName: "own-drivers.csv", table: rosterDrivers },
      { fileName: "deliveries.csv", table: deliveries },
      { fileName: "accessorials.csv", table: deliveryAccessorials },
      { fileName: "stop-visits.csv", table: stopVisits },
      { fileName: "zones.csv", table: organizationZones },
      { fileName: "zone-visits.csv", table: zoneVisits },
      { fileName: "teams.csv", table: teams },
      { fileName: "team-customers.csv", table: teamCustomers },
    ] as const;

    const files: ExportFile[] = [];

    for (const { fileName, table } of scoped) {
      const columns = exportedColumns(table);

      // oxlint-disable-next-line eslint/no-await-in-loop -- One table at a time keeps memory bounded to one result.
      const rows = await this.txHost.tx
        .select(columns)
        .from(table)
        .where(eq(table.organizationId, organizationId));

      files.push({
        fileName,
        columns: Object.keys(columns),
        rows: exportRowsSchema.parse(rows),
      });
    }

    const stopColumns = exportedColumns(deliveryStops);

    const stops = await this.txHost.tx
      .select(stopColumns)
      .from(deliveryStops)
      .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
      .where(eq(deliveries.organizationId, organizationId))
      .orderBy(asc(deliveryStops.deliveryId), asc(deliveryStops.position));

    files.push({
      fileName: "stops.csv",
      columns: Object.keys(stopColumns),
      rows: exportRowsSchema.parse(stops),
    });

    // People go out by the name the organization knows them by, never by
    // account id, like the rest of the export.
    const teamMemberColumns = {
      teamId: teamMembers.teamId,
      memberName: users.name,
      createdAt: teamMembers.createdAt,
    };

    const teamMemberRows = await this.txHost.tx
      .select(teamMemberColumns)
      .from(teamMembers)
      .innerJoin(users, eq(users.id, teamMembers.userId))
      .where(eq(teamMembers.organizationId, organizationId))
      .orderBy(asc(teamMembers.teamId), asc(users.name));

    files.push({
      fileName: "team-members.csv",
      columns: Object.keys(teamMemberColumns),
      rows: exportRowsSchema.parse(teamMemberRows),
    });

    return files;
  }
}
