import type { GeofenceShape } from "@roadvant/shared/geofence";

/** Standard instructions at the shipping facilities, which open each lane. */
export const PICKUP_INSTRUCTIONS =
  "Check in at gate 3 with the pickup number. Use shipping docks 4–8. Clean, dry trailer required; driver must count pallets before sealing.";

/** Standard instructions at the receiving facilities, which close each lane. */
export const DROPOFF_INSTRUCTIONS =
  "Enter through the truck entrance on the west side. Report to receiving before backing into a dock. Retain a signed delivery receipt.";

// Fictional facilities on plausible freight lanes, twenty US freight markets;
// each address stays in its market. Coordinates sit in each market's
// industrial district, standing in for a geocoder result.
export const FACILITIES = [
  {
    locationName: "Peachtree Packaging — Atlanta Shipping",
    street:
      "1840 South Fulton Industrial Parkway, Building C, Shipping Office (truck entrance from the service road)",
    city: "Atlanta",
    region: "Georgia",
    postalCode: "30336",
    latitude: 33.734,
    longitude: -84.559,
    country: "United States",
    timeZone: "America/New_York",
  },
  {
    locationName: "Lakeshore Paper — Joliet Receiving",
    street: "720 Logistics Drive",
    city: "Joliet",
    region: "Illinois",
    postalCode: "60436",
    latitude: 41.5,
    longitude: -88.13,
    country: "United States",
    timeZone: "America/Chicago",
  },
  {
    locationName: "Prairie Home Supply — Dallas Distribution",
    street: "2650 West Commerce Street",
    city: "Dallas",
    region: "Texas",
    postalCode: "75212",
    latitude: 32.777,
    longitude: -96.87,
    country: "United States",
    timeZone: "America/Chicago",
  },
  {
    locationName: "Front Range Home Supply — Aurora Warehouse",
    street: "14800 East 32nd Avenue",
    city: "Aurora",
    region: "Colorado",
    postalCode: "80011",
    latitude: 39.762,
    longitude: -104.813,
    country: "United States",
    timeZone: "America/Denver",
  },
  {
    locationName: "Pacific Shelf Foods — Ontario Shipping",
    street: "910 South Milliken Avenue",
    city: "Ontario",
    region: "California",
    postalCode: "91761",
    latitude: 34.048,
    longitude: -117.556,
    country: "United States",
    timeZone: "America/Los_Angeles",
  },
  {
    locationName: "Sonoran Grocery — Phoenix Receiving",
    street: "3840 West Buckeye Road",
    city: "Phoenix",
    region: "Arizona",
    postalCode: "85009",
    latitude: 33.437,
    longitude: -112.138,
    country: "United States",
    timeZone: "America/Phoenix",
  },
  {
    locationName: "Riverbend Appliance — Memphis Plant",
    street: "4100 Air Park Street",
    city: "Memphis",
    region: "Tennessee",
    postalCode: "38118",
    latitude: 35.043,
    longitude: -89.951,
    country: "United States",
    timeZone: "America/Chicago",
  },
  {
    locationName: "Crossroads Home Center — Indianapolis DC",
    street: "2250 South High School Road",
    city: "Indianapolis",
    region: "Indiana",
    postalCode: "46241",
    latitude: 39.729,
    longitude: -86.27,
    country: "United States",
    timeZone: "America/Indiana/Indianapolis",
  },
  {
    locationName: "Riverbend Appliance — Nashville Warehouse",
    street: "1301 Antioch Pike",
    city: "Nashville",
    region: "Tennessee",
    postalCode: "37211",
    latitude: 36.099,
    longitude: -86.723,
    country: "United States",
    timeZone: "America/Chicago",
  },
  {
    locationName: "Bluegrass Home Stores — Louisville Receiving",
    street: "7300 Distribution Drive",
    city: "Louisville",
    region: "Kentucky",
    postalCode: "40258",
    latitude: 38.126,
    longitude: -85.871,
    country: "United States",
    timeZone: "America/Kentucky/Louisville",
  },
  {
    locationName: "Gulf Coast Building Products — Houston Yard",
    street: "8800 Clinton Drive",
    city: "Houston",
    region: "Texas",
    postalCode: "77029",
    latitude: 29.743,
    longitude: -95.262,
    country: "United States",
    timeZone: "America/Chicago",
  },
  {
    locationName: "Red Dirt Builders Supply — Oklahoma City",
    street: "5600 Southwest 29th Street",
    city: "Oklahoma City",
    region: "Oklahoma",
    postalCode: "73179",
    latitude: 35.436,
    longitude: -97.617,
    country: "United States",
    timeZone: "America/Chicago",
  },
  {
    locationName: "Gulf Coast Building Products — Laredo Cross-Dock",
    street: "13100 Mines Road",
    city: "Laredo",
    region: "Texas",
    postalCode: "78045",
    latitude: 27.618,
    longitude: -99.531,
    country: "United States",
    timeZone: "America/Chicago",
  },
  {
    locationName: "Alamo Lumber & Supply — San Antonio",
    street: "4900 Southeast Loop 410",
    city: "San Antonio",
    region: "Texas",
    postalCode: "78222",
    latitude: 29.367,
    longitude: -98.393,
    country: "United States",
    timeZone: "America/Chicago",
  },
  {
    locationName: "Ozark Fresh Foods — Kansas City Cold Storage",
    street: "1500 Northeast Parvin Road",
    city: "Kansas City",
    region: "Missouri",
    postalCode: "64116",
    latitude: 39.163,
    longitude: -94.556,
    country: "United States",
    timeZone: "America/Chicago",
  },
  {
    locationName: "Buckeye Grocers — Columbus Distribution",
    street: "2800 Rohr Road",
    city: "Columbus",
    region: "Ohio",
    postalCode: "43137",
    latitude: 39.814,
    longitude: -82.926,
    country: "United States",
    timeZone: "America/New_York",
  },
  {
    locationName: "Coastal Import Partners — Savannah Port Warehouse",
    street: "200 Grange Road",
    city: "Savannah",
    region: "Georgia",
    postalCode: "31407",
    latitude: 32.143,
    longitude: -81.163,
    country: "United States",
    timeZone: "America/New_York",
  },
  {
    locationName: "Piedmont Outfitters — Charlotte DC",
    street: "11000 Westlake Drive",
    city: "Charlotte",
    region: "North Carolina",
    postalCode: "28273",
    latitude: 35.143,
    longitude: -80.94,
    country: "United States",
    timeZone: "America/New_York",
  },
  {
    locationName: "Pacific Shelf Foods — Stockton Shipping",
    street: "3200 East Mariposa Road",
    city: "Stockton",
    region: "California",
    postalCode: "95205",
    latitude: 37.92,
    longitude: -121.236,
    country: "United States",
    timeZone: "America/Los_Angeles",
  },
  {
    locationName: "Wasatch Market — Salt Lake City Receiving",
    street: "5200 West Amelia Earhart Drive",
    city: "Salt Lake City",
    region: "Utah",
    postalCode: "84116",
    latitude: 40.774,
    longitude: -112.02,
    country: "United States",
    timeZone: "America/Denver",
  },
] as const;

export type SeedFacility = (typeof FACILITIES)[number];

/**
 * Facilities pair up into lanes, shipper then receiver: 0 Atlanta–Joliet,
 * 1 Dallas–Aurora, 2 Ontario–Phoenix, 3 Memphis–Indianapolis, 4
 * Nashville–Louisville, 5 Houston–Oklahoma City, 6 Laredo–San Antonio, 7
 * Kansas City–Columbus, 8 Savannah–Charlotte and 9 Stockton–Salt Lake City.
 */
export function laneOf(facilityIndex: number) {
  return Math.floor(facilityIndex / 2);
}

/** The fixture facility at `index`; throws on an index outside the fixtures. */
export function facilityAt(index: number): SeedFacility {
  const facility = FACILITIES[index];

  if (!facility) {
    throw new Error(`Unknown seed facility ${index}`);
  }

  return facility;
}

/**
 * Arrival areas set on some facilities (the rest use the default circle):
 * Atlanta's yard is large enough to need a wider circle, and the Dallas
 * distribution center has its yard drawn as an outline. Stops copy them.
 */
const FACILITY_ARRIVAL_AREAS = new Map<number, GeofenceShape>([
  [0, { kind: "circle", radiusMeters: 400 }],
  [
    2,
    {
      kind: "outline",
      outline: {
        type: "Polygon",
        coordinates: [
          [
            [-96.8725, 32.7755],
            [-96.8675, 32.7755],
            [-96.8675, 32.7785],
            [-96.8725, 32.7785],
            [-96.8725, 32.7755],
          ],
        ],
      },
    },
  ],
]);

/** The arrival area of a fixture facility; null is the default circle. */
export function facilityArrivalArea(facilityIndex: number) {
  return FACILITY_ARRIVAL_AREAS.get(facilityIndex) ?? null;
}
