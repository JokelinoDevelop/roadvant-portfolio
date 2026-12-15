import { customerContacts } from "@/core/database/schemas";
import type { CustomerInsert } from "@/core/database/schemas";
import { GeocodeStatus } from "@/core/geocoding/geocodable-address";

export type CustomerTenant = "primary" | "secondary";

type ContactRole = (typeof customerContacts.$inferInsert)["role"];

export type ExtraLocation = {
  name: string;
  street: string;
  city: string;
  region: string;
  postalCode: string;
  timeZone: string;
  archived?: boolean;
} & (
  | {
      geocodeStatus: typeof GeocodeStatus.Resolved;
      latitude: number;
      longitude: number;
    }
  | {
      geocodeStatus:
        | typeof GeocodeStatus.Pending
        | typeof GeocodeStatus.Unresolved
        | typeof GeocodeStatus.Failed;
    }
);

export type CustomerProfile = Omit<
  CustomerInsert,
  "organizationId" | "createdBy" | "id" | "archivedAt"
> & {
  tenant: CustomerTenant;
  /** Lanes whose loads this customer books; its facilities become saved locations. */
  lanes: number[];
  archived?: boolean;
  contacts: {
    name: string;
    email: string;
    phone?: string;
    role: ContactRole;
    notes?: string;
    archived?: boolean;
  }[];
  extraLocations?: ExtraLocation[];
};

/**
 * Every lane belongs to one customer per tenant, so each load's customer
 * follows from where it picks up. Two primary customers book nothing: one is
 * archived, the other has only addresses the geocoder has not placed.
 */
export const CUSTOMER_PROFILES: CustomerProfile[] = [
  {
    tenant: "primary",
    lanes: [0],
    name: "Hearthland Retail Supply",
    email: "shipping@hearthland-retail.test",
    phone: "+1 704 555 0190",
    notes: "Packaging and paper replenishment for the Southeast stores.",
    billingAddress:
      "Hearthland Retail Supply\nAccounts Payable\n455 Commerce Way\nCharlotte, NC 28202",
    paymentTermsDays: 30,
    creditLimitCents: 2_500_000,
    creditLimitCurrency: "USD",
    contacts: [
      {
        name: "Grace Holloway",
        email: "grace.holloway@hearthland-retail.test",
        phone: "+1 704 555 0191",
        role: "shipping",
        notes: "Books loads by noon for next-day pickup.",
      },
      {
        name: "Victor Alvarez",
        email: "victor.alvarez@hearthland-retail.test",
        phone: "+1 815 555 0147",
        role: "receiving",
      },
      {
        name: "Dana Whitfield",
        email: "ap@hearthland-retail.test",
        role: "billing",
        notes: "Invoices need the PO number and signed POD attached.",
      },
      {
        name: "Ben Okafor",
        email: "ben.okafor@hearthland-retail.test",
        role: "other",
        notes: "Former logistics manager.",
        archived: true,
      },
    ],
    extraLocations: [
      {
        name: "Hearthland — Former Joliet Cross-Dock",
        street: "1500 Channahon Road",
        city: "Joliet",
        region: "Illinois",
        postalCode: "60436",
        timeZone: "America/Chicago",
        geocodeStatus: GeocodeStatus.Resolved,
        latitude: 41.49,
        longitude: -88.16,
        archived: true,
      },
    ],
  },
  {
    tenant: "primary",
    lanes: [1],
    name: "Prairie Home Supply",
    email: "logistics@prairiehome.test",
    phone: "+1 214 555 0133",
    billingAddress:
      "Prairie Home Supply\n2650 West Commerce Street\nDallas, TX 75212",
    paymentTermsDays: 45,
    creditLimitCents: 1_500_000,
    creditLimitCurrency: "USD",
    contacts: [
      {
        name: "Hannah Brooks",
        email: "hannah.brooks@prairiehome.test",
        phone: "+1 214 555 0134",
        role: "shipping",
      },
      {
        name: "Carlos Mendez",
        email: "billing@prairiehome.test",
        role: "billing",
      },
    ],
  },
  {
    tenant: "primary",
    lanes: [2, 9],
    name: "Pacific Shelf Foods",
    email: "transport@pacificshelf.test",
    phone: "+1 909 555 0118",
    notes:
      "Grocery receivers run tight appointments; detention terms agreed in the 2026 contract.",
    detentionFreeMinutes: 180,
    detentionRateCents: 9000,
    billingAddress:
      "Pacific Shelf Foods\nFinance Department\n910 South Milliken Avenue\nOntario, CA 91761",
    paymentTermsDays: 15,
    contacts: [
      {
        name: "Mei Tanaka",
        email: "mei.tanaka@sonorangrocery.test",
        phone: "+1 602 555 0175",
        role: "receiving",
        notes: "Receiving lead at the Phoenix DC.",
      },
      {
        name: "Owen Gallagher",
        email: "payables@pacificshelf.test",
        role: "billing",
      },
    ],
  },
  {
    tenant: "primary",
    lanes: [3, 4],
    name: "Riverbend Appliance Co.",
    email: "traffic@riverbendappliance.test",
    phone: "+1 901 555 0122",
    notes:
      "Ships finished appliances from Memphis and Nashville; some loads drop at two stores.",
    billingAddress:
      "Riverbend Appliance Co.\nAccounts Payable\n4100 Air Park Street\nMemphis, TN 38118",
    paymentTermsDays: 30,
    creditLimitCents: 3_000_000,
    creditLimitCurrency: "USD",
    contacts: [
      {
        name: "Terrence Webb",
        email: "terrence.webb@riverbendappliance.test",
        phone: "+1 901 555 0123",
        role: "shipping",
      },
      {
        name: "Alicia Moreno",
        email: "ap@riverbendappliance.test",
        role: "billing",
      },
    ],
  },
  {
    tenant: "primary",
    lanes: [5, 6],
    name: "Gulf Coast Building Products",
    email: "dispatch@gulfcoastbuilding.test",
    phone: "+1 713 555 0161",
    notes:
      "Lumber, rebar and drywall out of Houston and the Laredo cross-dock. Flatbed and step deck.",
    billingAddress:
      "Gulf Coast Building Products\n8800 Clinton Drive\nHouston, TX 77029",
    paymentTermsDays: 30,
    creditLimitCents: 4_000_000,
    creditLimitCurrency: "USD",
    contacts: [
      {
        name: "Ruben Salazar",
        email: "ruben.salazar@gulfcoastbuilding.test",
        phone: "+1 956 555 0140",
        role: "shipping",
        notes: "Runs the Laredo cross-dock; tarps required on every flatbed.",
      },
      {
        name: "Kim Doucet",
        email: "payables@gulfcoastbuilding.test",
        role: "billing",
      },
    ],
  },
  {
    tenant: "primary",
    lanes: [7],
    name: "Ozark Fresh Foods",
    email: "logistics@ozarkfresh.test",
    phone: "+1 816 555 0187",
    notes: "Frozen and chilled grocery; reefer set points are on every BOL.",
    paymentTermsDays: 21,
    contacts: [
      {
        name: "Molly Hendricks",
        email: "molly.hendricks@ozarkfresh.test",
        phone: "+1 816 555 0188",
        role: "shipping",
      },
    ],
  },
  {
    tenant: "primary",
    lanes: [8],
    name: "Coastal Import Partners",
    email: "drayage@coastalimport.test",
    phone: "+1 912 555 0110",
    notes:
      "Import containers from the Port of Savannah; power-only moves on customer trailers.",
    paymentTermsDays: 30,
    contacts: [
      {
        name: "Darnell Price",
        email: "darnell.price@coastalimport.test",
        phone: "+1 912 555 0111",
        role: "shipping",
      },
      {
        name: "Sara Lindgren",
        email: "sara.lindgren@piedmontoutfitters.test",
        role: "receiving",
        notes: "Receiving lead at the Charlotte DC.",
      },
    ],
  },
  {
    tenant: "primary",
    lanes: [],
    name: "Granite State Hardware",
    email: "freight@granitestate.test",
    notes: "New account; first loads expected next month.",
    contacts: [
      {
        name: "Ruth Lindqvist",
        email: "ruth.lindqvist@granitestate.test",
        role: "shipping",
      },
    ],
    extraLocations: [
      {
        name: "Granite State Hardware — Manchester DC",
        street: "88 Industrial Park Drive",
        city: "Manchester",
        region: "New Hampshire",
        postalCode: "03109",
        timeZone: "America/New_York",
        geocodeStatus: GeocodeStatus.Pending,
      },
      {
        name: "Granite State Hardware — North Yard",
        street: "Lot 4, Old Quarry Access",
        city: "Hooksett",
        region: "New Hampshire",
        postalCode: "03106",
        timeZone: "America/New_York",
        geocodeStatus: GeocodeStatus.Unresolved,
      },
      {
        name: "Granite State Hardware — Nashua Store",
        street: "310 Amherst Street",
        city: "Nashua",
        region: "New Hampshire",
        postalCode: "03063",
        timeZone: "America/New_York",
        geocodeStatus: GeocodeStatus.Failed,
      },
    ],
  },
  {
    tenant: "primary",
    lanes: [],
    archived: true,
    name: "Magnolia Paper Co.",
    email: "orders@magnoliapaper.test",
    notes: "Account closed after the 2025 season.",
    contacts: [
      {
        name: "Ivy Chambers",
        email: "ivy.chambers@magnoliapaper.test",
        role: "billing",
      },
    ],
  },
  {
    tenant: "secondary",
    lanes: [0, 1],
    name: "Westbridge Wholesale",
    email: "dispatch@westbridge.test",
    paymentTermsDays: 30,
    contacts: [
      {
        name: "Leo Fischer",
        email: "leo.fischer@westbridge.test",
        role: "shipping",
      },
    ],
  },
  {
    tenant: "secondary",
    lanes: [2],
    name: "Northgate Grocers",
    email: "inbound@northgate.test",
    paymentTermsDays: 21,
    contacts: [
      {
        name: "Amara Nwosu",
        email: "amara.nwosu@northgate.test",
        role: "receiving",
      },
    ],
  },
];

/** Receiving hours and dock notes for each fixture facility, by index. */
export const FACILITY_DETAILS = [
  {
    receivingHours: "Mon–Fri 06:00–15:00",
    dockNotes: "Docks 4–8 for live loads.",
  },
  {
    receivingHours: "Mon–Sat 05:00–13:00",
    dockNotes: "Drop trailers in row C.",
  },
  { receivingHours: "Mon–Fri 07:00–16:00", dockNotes: null },
  {
    receivingHours: "Mon–Fri 06:00–14:00, closed holidays",
    dockNotes: "Lumper service on site.",
  },
  {
    receivingHours: "24/7 by appointment",
    dockNotes: "Reefer docks 1–6; dry docks 7–20.",
  },
  {
    receivingHours: "Sun–Fri 04:00–12:00",
    dockNotes: "Lumper fee charged per pallet.",
  },
  {
    receivingHours: "Mon–Sat 06:00–18:00",
    dockNotes: "Appliances load from docks 10–16; bring straps.",
  },
  { receivingHours: "Mon–Fri 05:00–14:00", dockNotes: null },
  { receivingHours: "Mon–Fri 07:00–17:00", dockNotes: "Live loads only." },
  {
    receivingHours: "Mon–Fri 06:00–15:00",
    dockNotes: "Store deliveries check in at the guard shack.",
  },
  {
    receivingHours: "Mon–Sat 06:00–16:00",
    dockNotes: "Flatbeds load in the north yard; tarps required.",
  },
  { receivingHours: "Mon–Fri 07:00–15:00", dockNotes: "Forklift unload." },
  {
    receivingHours: "24/7",
    dockNotes: "Border freight; have the customs paperwork ready.",
  },
  { receivingHours: "Mon–Fri 06:00–14:00", dockNotes: null },
  {
    receivingHours: "24/7 by appointment",
    dockNotes: "Pre-cool to the set point on the BOL.",
  },
  {
    receivingHours: "Sun–Fri 03:00–13:00",
    dockNotes: "Reefer docks 1–12. Lumper on site.",
  },
  {
    receivingHours: "Mon–Sat 06:00–20:00",
    dockNotes: "Containers pull from the port lot; check the chassis.",
  },
  {
    receivingHours: "Mon–Fri 06:00–15:00",
    dockNotes: "Drop trailers allowed.",
  },
  { receivingHours: "24/7 by appointment", dockNotes: "Reefer docks 1–8." },
  {
    receivingHours: "Mon–Sat 04:00–12:00",
    dockNotes: "Grocery receiving; appointments are firm.",
  },
] as const;
