// Draft, pending legal review. The inventory is derived from the database
// schemas (apps/api/src/core/database/schemas), the mobile permissions
// (apps/mobile/app.json) and the configured providers (apps/api/src/env.ts);
// keep it in step with them.
import { TRACKING_RETENTION_YEARS } from "@roadvant/shared/legal-documents";

type InventoryRow = {
  category: string;
  details: string;
  purpose: string;
  seenBy: string;
  kept: string;
};

const inventory: InventoryRow[] = [
  {
    category: "Account",
    details:
      "Name, email address, password (stored only as a hash) or, with Google sign-in, the Google account identifier and the sign-in tokens Google returns; email verification status, role, and any suspension by our administrators.",
    purpose: "Sign you in, identify you to your team, send account emails.",
    seenBy:
      "Members of your organizations; organizations whose deliveries you accept see your name and email.",
    kept: "Until your account is deleted.",
  },
  {
    category: "Phone number",
    details: "Optional; added only after you confirm it with a code.",
    purpose: "Let a broker call you about a delivery you accepted.",
    seenBy: "Organizations whose deliveries you accept.",
    kept: "Until you remove it or your account is deleted.",
  },
  {
    category: "Profile picture",
    details: "Optional photo you upload or take.",
    purpose: "Show who you are in the app.",
    seenBy: "People who work with you in Roadvant.",
    kept: "Until you remove it or your account is deleted.",
  },
  {
    category: "Precise location",
    details:
      "GPS position, accuracy and time from the driver app, including in the background while the app is closed or not in use, only while a delivery the driver started is recording; near a stop it records more often (about every 15 seconds). Includes an app installation identifier. On a day with a pickup, the phone itself checks whether the driver has come near the pickup, so the app can offer to start sharing; nothing is sent until sharing starts. Separately, a one-time position rounded to about 1 km when the driver opens “Near me”, not stored.",
    purpose:
      "Show where the load is, estimate arrival and keep the route driven; record arrival and departure times at stops and company places automatically; show when a truck has been stopped away from its stops; find requests near the driver; help the organization a driver works for see which of its drivers is closest to a new pickup, from location it already has.",
    seenBy:
      "The organization that sent the delivery; anyone holding a tracking link that organization shares sees an approximate latest position and a line between the stops, without the driver's name or the route driven.",
    kept: `${TRACKING_RETENTION_YEARS} years after the delivery is completed or cancelled, then deleted.`,
  },
  {
    category: "Check-in answers",
    details:
      "When an organization or the app asks a driver where they are (a check-in), the driver's chosen answer, an optional delay and note, and one position taken when answering if the phone can give one quickly. While a check-in waits on the open delivery, the app reads the phone's motion to ask only when it is stationary; that reading stays on the phone.",
    purpose:
      "Tell the organization why a load is late or quiet without a phone call, and never ask a driver to tap the phone while driving.",
    seenBy:
      "The organization that sent the delivery; a note is also posted to the delivery's chat.",
    kept: "With the delivery record.",
  },
  {
    category: "Device push token",
    details: "Push notification address of the phone and its platform.",
    purpose: "Notify drivers of new requests and changes.",
    seenBy: "Not shown to anyone; sent to Expo to deliver notifications.",
    kept: "Until you sign out on that phone.",
  },
  {
    category: "Proof of delivery",
    details:
      "Photos of paperwork, cargo, exceptions and receipts; receiver signatures and names; seal numbers; notes.",
    purpose: "Prove a delivery was made and support billing.",
    seenBy: "The organization that sent the delivery.",
    kept: "With the delivery record.",
  },
  {
    category: "Delivery documents",
    details:
      "Files an organization attaches to a delivery, such as rate confirmations and bills of lading.",
    purpose: "Keep a delivery's paperwork together.",
    seenBy:
      "The organization; the assigned driver for files marked visible to drivers.",
    kept: "Until the organization deletes them (removed files are purged after 30 days).",
  },
  {
    category: "Messages",
    details:
      "Chat messages between an organization and a driver about a delivery.",
    purpose: "Coordinate the delivery.",
    seenBy: "The organization and the assigned driver.",
    kept: "With the delivery record.",
  },
  {
    category: "Business records",
    details:
      "Deliveries, stops and addresses, customers and their contacts, carriers and their drivers, the organization's own drivers (contact, equipment and an optional home base), accessorial charges, driver requests (with the invited driver's email).",
    purpose: "Run the organization's freight operations.",
    seenBy: "The organization; drivers see the deliveries sent to them.",
    kept: "Until the organization deletes them or its account.",
  },
  {
    category: "Delivery activity",
    details:
      "Who did what on a delivery and when: requests sent, accepted or declined, arrivals, departures, edits, cancellations and the emails these triggered.",
    purpose: "Give the organization a history of each delivery.",
    seenBy: "The organization.",
    kept: "With the delivery record.",
  },
  {
    category: "Terms acceptance",
    details:
      "Which versions of the Terms of Service and Privacy Policy you accepted, and when.",
    purpose: "Record your agreement.",
    seenBy: "Our staff, if needed to show your agreement.",
    kept: "Until your account is deleted.",
  },
  {
    category: "Notifications",
    details:
      "In-app notifications, your notification preferences, and records of notification emails and pushes sent to you.",
    purpose: "Tell you what needs attention.",
    seenBy: "Only you.",
    kept: "Notifications for 90 days; preferences until your account is deleted.",
  },
  {
    category: "Sessions and logs",
    details:
      "Session records with IP address and browser or device type; server logs with request time, path, status and IP address.",
    purpose: "Keep you signed in, secure the service and fix problems.",
    seenBy:
      "Our staff and hosting providers, for operation and security. Our administrators can view accounts and, to investigate a problem you report, sign in as you; such sessions are recorded.",
    kept: "Sessions until they expire (7 days without use) or you sign out; logs for [Log retention period].",
  },
];

/** Every category of personal information Roadvant collects, as a table. */
export function PrivacyDataInventory() {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[44rem] border-collapse text-sm">
        <thead>
          <tr>
            <th scope="col">Information</th>
            <th scope="col">What it includes</th>
            <th scope="col">Why</th>
            <th scope="col">Who sees it</th>
            <th scope="col">How long we keep it</th>
          </tr>
        </thead>
        <tbody>
          {inventory.map((row) => (
            <tr key={row.category}>
              <th scope="row">{row.category}</th>
              <td>{row.details}</td>
              <td>{row.purpose}</td>
              <td>{row.seenBy}</td>
              <td>{row.kept}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type SubProcessorRow = {
  name: string;
  role: string;
  information: string;
};

const subProcessors: SubProcessorRow[] = [
  {
    name: "[Hosting provider]",
    role: "Runs the application, database and cache",
    information: "All information listed above",
  },
  {
    name: "[Object storage provider]",
    role: "Stores files",
    information: "Profile pictures, proof of delivery and delivery documents",
  },
  {
    name: "[Email provider]",
    role: "Sends email",
    information:
      "Email address, name and the content of account, request and notification emails",
  },
  {
    name: "Expo (650 Industries, Inc.)",
    role: "Delivers push notifications to the driver app, through Apple Push Notification service and Firebase Cloud Messaging",
    information:
      "Push token and notification text (also received by Apple or Google)",
  },
  {
    name: "Google",
    role: "Sign in with Google, when you choose it",
    information:
      "Name, email address, Google account identifier and sign-in tokens",
  },
  {
    name: "OpenStreetMap Nominatim",
    role: "Turns stop and customer addresses into map coordinates",
    information: "Addresses of stops and locations (never drivers' positions)",
  },
  {
    name: "OpenFreeMap",
    role: "Serves map images in the web app and tracking pages",
    information:
      "The viewer's IP address and the map area being viewed (map images are requested by the browser)",
  },
  {
    name: "[Routing provider, if enabled: OSRM host or OpenRouteService]",
    role: "Calculates driving distance and time between stops",
    information:
      "Stop coordinates and, during a delivery, the driver's last position",
  },
];

/** The third parties that process personal information for Roadvant. */
export function PrivacySubProcessors() {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[36rem] border-collapse text-sm">
        <thead>
          <tr>
            <th scope="col">Provider</th>
            <th scope="col">What they do</th>
            <th scope="col">Information they receive</th>
          </tr>
        </thead>
        <tbody>
          {subProcessors.map((row) => (
            <tr key={row.name}>
              <th scope="row">{row.name}</th>
              <td>{row.role}</td>
              <td>{row.information}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
