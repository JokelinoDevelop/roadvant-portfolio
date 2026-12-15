# Roadvant — Product & Feature Scope

> A lightweight, self-hostable **MacroPoint alternative**: brokers manage drivers, create and assign deliveries, track them live on a map, and replay historical routes over time. Built as a diploma thesis project.

This document is the product north star. It defines **who** uses the app, **what** it does, **how** features are grouped, and **in what order** they should be built. It is intentionally scoped so that a strong MVP is achievable, with clearly separated stretch goals to grow into.

---

## 1. Vision & Problem

Freight brokers and small carriers need to know **where a load is right now** and **where it has been**, without expensive enterprise telematics. Today that means manual "check calls" (phoning the driver) or costly platforms like MacroPoint / project44 / FourKites.

**Roadvant** replaces the manual check call with:

- A **broker web app** to manage drivers and deliveries and watch everything on a live map.
- A **driver mobile app** that streams GPS location in the background while a delivery is active.
- A **tracking backend** that ingests location pings, detects arrivals/departures via geofences, computes ETAs, and stores a full breadcrumb history for replay.

### What success looks like (thesis demo)

1. A broker creates a delivery with a pickup and a drop-off, then assigns it to a driver.
2. The driver receives it on the phone, accepts, and starts driving.
3. The broker watches the driver's dot move across the map in real time, with a live ETA.
4. On completion, the broker scrubs a timeline to replay the exact route the driver took, with timestamps and stop/dwell markers.

---

## 2. Actors & Roles

Roadvant is for small-to-mid US freight brokerages. Access works at three levels.

**Organization roles** (web), one per membership, named after brokerage jobs. Defined once in `packages/shared/src/organization-permissions.ts`; the API enforces them and the web hides what a role cannot use.

| Role | Job | Can | Cannot |
| --- | --- | --- | --- |
| **Owner** | Owns the company | Everything | — |
| **Manager** | Operations manager, team lead | People and invitations, settings, every load, rates, accessorial decisions and settlement | Delete or export the organization; touch an owner |
| **Broker** | Customer and carrier sales | Customers, rates, creating, assigning and cancelling loads, accessorial decisions, carriers and drivers | Settle accessorials; people or settings |
| **Dispatcher** | Track and trace | Work booked loads (details, stops, milestones, completion, driver requests, tracking links), documents, edit carriers and drivers | See carrier pay or margin; change rates; create or cancel loads; customer, carrier or driver records beyond edits |
| **Accounting** | Receivables and payables | Read loads and rates, documents, bill and mark accessorials paid | Edit loads; decide accessorials |

Every role reads carriers, drivers and the organization's people; which loads and customers it reads also depends on the member's customer access (below). Only an owner grants, changes or removes the owner role. An invitation always names its role, never owner: ownership moves only by transfer.

**Teams and customer access.** Roles decide what someone can do; customer access decides which customers, and everything under them, they see. Each member is set to **All customers** (every customer their role allows) or **Team customers** (only customers assigned to a team they are on). Owners and managers always see all customers. A team groups people with the customers they work; a customer may be on several teams, and a member on several teams sees all of theirs. Team customers on no team sees nothing, and a customer on no team is seen only by members with All customers. Being on a team never restricts someone set to All customers. Owners and managers manage teams and set each member's access; new invitees start at Team customers when the organization has teams and at All customers when it has none. Teams are optional: an organization that never creates one works as if teams did not exist.

**Drivers** (mobile) have no role: any account sees a load once it accepts that load's request, or as soon as the organization assigns it to them as one of its own drivers, and loses it when the request is withdrawn or reassigned.

**Platform roles** (`user`, `admin`, `superadmin`) are for operating Roadvant itself (support, organizations, platform analytics); every customer's staff are `user`. An `admin` sees and acts on ordinary users only (ban, impersonate, sign out, edit); a `superadmin` on everyone, and only a superadmin grants platform roles. Platform admins work from two directories: **Users** (every account with its organizations, platform role, ban and email status, and **last active**: the last sign-in or session refresh, about daily while in use, never an admin impersonating them; tabs for everyone, those active in the last 7 days, admins, banned and unverified, each with its count; and a page per user with their organizations, the devices they are signed in on, and ban and delete) and **Organizations** (each company's owner, members, active loads, last activity and any pending deletion, those being deleted listed last, with a page per organization). An admin deletes an organization by typing its name: members lose access at once and the data is erased in the background.

**Customers / shippers** _(stretch)_: a read-only, tokenized tracking page per delivery, no login.

---

## 3. Core Domain Model

The whole product revolves around a small number of entities. Everything else is a feature on top of these.

```
Organization
  └── Users (admin / dispatcher)
  └── Teams ──── members (Users) · customers
  └── Drivers ──── (optional) Vehicle
        └── LocationPings (time-series breadcrumb)
  └── Deliveries
        ├── Stops (pickup, drop-off, multi-stop)   ── Geofence
        ├── StatusEvents (lifecycle audit trail)
        ├── LocationPings (breadcrumb scoped to the trip)
        ├── Documents / Proof of Delivery
        └── assignedDriver → Driver
```

**Entity glossary**

- **Organization** — the broker company; the multi-tenancy boundary. Everything is scoped to an org.
- **Team** — a group of the organization's people and the customers they work; members set to Team customers see only their teams' customers.
- **Driver** — a person who drives; has status (available / on-delivery / offline), contact info, optionally a vehicle.
- **Delivery (a.k.a. Load / Shipment)** — the central unit of work. Has stops, a lifecycle status, an assigned driver, cargo/reference details.
- **Stop** — an ordered location on a delivery (pickup, drop-off, or intermediate) with an address, coordinates, and a time window.
- **Geofence** — a circular (or polygon) zone around a stop used to auto-detect arrival/departure.
- **LocationPing** — a single `(lat, lng, heading, speed, timestamp)` sample. The raw material for both live tracking and history.
- **StatusEvent** — an append-only record of every status transition (who/what/when), powering the timeline and audit.
- **Document / POD** — photos, signatures, notes captured on delivery.
- **Message** — a text message on a delivery's chat thread between the broker's team and the delivery's driver; read-only once the delivery is closed.

---

## 4. Feature Areas

Each feature is tagged with a target phase (see §8 for the roadmap): **`[MVP]`** · **`[V1]`** · **`[Stretch]`**.

### 4.1 Identity, Organization & Access

- `[MVP]` Auth (email/password + OTP) — **already exists** via Better Auth. On the web, sign-in and sign-up also offer **Continue with Google**, and **Continue with Microsoft** where a deployment sets it up (`MICROSOFT_CLIENT_ID`/`MICROSOFT_CLIENT_SECRET` in the API, `VITE_MICROSOFT_SIGN_IN_ENABLED` in the web). A new password needs 12 characters or more and nothing else; sessions last across browser restarts.
- `[MVP]` Roles & permissions — extend to include `driver`; protect broker routes from drivers and vice-versa.
- `[MVP]` User management (invite/CRUD dispatchers) — **already exists** (`users` feature). An invitation link shows the company and the invited address before sign-in, then sends an address with an account to sign in and any other to sign up, with that address filled in; a used, canceled or expired link says so.
- `[V1]` Organization scoping (multi-tenant): every driver/delivery belongs to an org; queries are org-filtered.
- `[V1]` Self-serve organization: a person who registers on the web and belongs to no organization creates their own on the welcome screen (company name + time zone) and becomes its owner. One per user; further organizations stay a platform-admin action.
- `[V1]` Email verification before opening an organization: the API refuses to create one's own organization until the email address is verified, and the web sends an unverified user to a verify step (a 6-digit code emailed on arrival and checked as soon as the sixth digit is typed, resend with a 60-second cooldown, sign out for a mistyped address). It reuses the mobile app's email code, so a driver verified on mobile, and a Google user, are never asked again. Sign-in and accepting an invitation are not gated.
- `[V1]` Setup guide: a new organization sees a checklist above the deliveries list (add a customer, add a carrier or driver, create a delivery, send a driver request, invite a teammate). Steps tick from the records that exist, each role sees only the steps it can act on, and an owner or manager can dismiss it for everyone.
- `[V1]` Teams and customer access: owners and managers group people into teams, assign customers to them, and set each member to All customers or Team customers. Everything a Team customers member reads (customers, loads, documents, chat, analytics, notifications, the setup guide) is limited to their teams' customers; a record outside it answers as if it did not exist. Changes apply on the person's next request, and every team and access change is recorded for owners and managers.
- `[Stretch]` Team settings, org-level defaults (units, timezone, map provider keys).

### 4.2 Driver Management (Web)

- `[V1]` **Driver roster** (Drivers page): an organization that runs its own trucks keeps its drivers with name, email, phone, truck number, trailer number, an optional home base (city and region at least, located on the map) and notes; search, filter by availability, archive and unarchive. The list shows each driver's completed loads and on-time rate (all time, pickups and drop-offs together) and can be ordered by either, and its map shows only the loads these drivers run, never a carrier's. A roster driver is an address, not a login: they accept loads in the driver app with their own account and are not organization members.
- `[V1]` **Direct assignment**: planning or editing a load chooses a carrier or "Our driver". A load is either brokered or run by a roster driver, never both. Picking a driver fills in their truck and trailer numbers. One of the organization's own drivers is **assigned outright**: the load is theirs and under way without anything to accept (also when their email is typed on a load without a carrier), they are told by email and push, and one without an account yet finds the load the first time they open their loads. Assigning another roster driver reassigns it. Only a carrier's driver or someone invited by email is asked and has to accept; that offer expires after 2 hours unless another lifetime is chosen. The picker lists free drivers first, then by who is nearest the pickup. Archived drivers keep their loads but take no new ones.
- `[V1]` **Availability at a glance**, derived from loads and tracking and never stored: free, request pending (which load) or on a load (which load, and the last location time while tracking is live). Shown on the Drivers page, in the pickers and on the driver page, refreshed every minute.
- `[V1]` **Nearest available driver**: the driver choice for a load lists the organization's drivers best first. Each driver's origin is where their current load ends, else their most recent drop within five days, else their home base; they are free now, or at the final stop's ETA (or window end) when on a load. The list shows the distance in miles, where it is measured from, the approximate free time and whether they make the pickup window (makes it, tight in its last 30 minutes, late), ordered by that and then by drive time. Drive times are estimated from the straight line and routed for the top five, marked "est." until routed. The request dialog also has a map of the pickup and the drivers. It informs and never decides: every driver stays pickable, nothing is assigned automatically, unknown locations are listed last, and hours of service are not considered. When ranking fails, or the pickup is not located yet, drivers are listed by name.
- `[V1]` Driver page: availability, current and upcoming loads, past loads, and on-time and dwell at pickups and drop-offs of completed loads (the analytics rules). No pay or detention: drivers are not paid through Roadvant.
- `[Stretch]` Hours of service, payroll, vehicle maintenance and ELD integration are out of scope.
- `[Stretch]` Driver documents (license expiry, insurance) with reminders.

### 4.3 Delivery / Load Management (Web)

- `[MVP]` Create a delivery: pickup stop + drop-off stop, each with address → geocoded coordinates and a time window.
- `[MVP]` Cargo & reference details: description, weight, reference/PO number, notes.
- `[MVP]` Assign / reassign a delivery to a driver.
- `[MVP]` **Status lifecycle** with an append-only event log:
  ```
  draft → assigned → accepted → en_route_to_pickup → at_pickup →
  picked_up → en_route_to_dropoff → at_dropoff → delivered → completed
                                                      ↘ cancelled
  ```
- `[MVP]` Delivery list (table) with filters: status, driver, date range — reuse the existing data-table pattern from the `users` feature.
- `[MVP]` Delivery detail page: stops, status timeline, assigned driver, live/last location.
- `[V1]` **Multi-stop** deliveries (ordered stops beyond a single pickup/drop-off).
- `[V1]` Manual status override by dispatcher (with reason, recorded as an event).
- `[Stretch]` Recurring / templated deliveries; CSV import of loads.

### 4.4 Real-Time Tracking (Web + Mobile)

- `[MVP]` Mobile streams **background GPS** while a delivery is active (`expo-location` + `expo-task-manager`).
- `[MVP]` Location ingestion endpoint on the API; pings stored as time-series.
- `[MVP]` **Live map** on the web: one dot per active driver/delivery, auto-updating.
- `[MVP]` Real-time transport: WebSocket (NestJS gateway) or SSE pushing new pings to subscribed dispatchers.
- `[V1]` Live **ETA** to the next stop (distance + routing provider).
- `[V1]` Multi-driver overview map with clustering; click a dot → jump to delivery.
- `[V1]` "Behind schedule" indicator when ETA exceeds the stop's time window.
- ✅ Adaptive sampling near stops: while recording, the phone watches its remaining stops (2 km OS regions, at most 20 on iOS) and records a fix every 15 seconds at high accuracy inside one, uploading at once; back to one a minute when it leaves, or 30 minutes after departing a stop nearby. Without "Always" location nothing is watched and recording works as before.
- ✅ Start prompt near the first pickup: on the day of a pickup, arriving within about 5 km of it asks the driver to start sharing; the Account setting "Start sharing near pickup" (off by default) starts it instead, through the usual start, and says so.
- ✅ Company zones on the board and delivery maps, behind a "Zones" legend toggle.
- ✅ Stopped en route: a truck that has stayed in one place for 20 minutes away from every stop and company zone shows "Stopped N min" beside the next stop's ETA, on the tracking map and the board, and in the late and running-late chips and notification when those hold; never an alert on its own, since drivers take required breaks.
- ✅ Off route: a truck more than 8 km from the route of its current leg for 10 minutes shows "Off route N min" on the list row and the tracking map, and in the running-late notification; never an alert on its own.
- `[Stretch]` Configurable ping frequency (battery vs. accuracy).

### 4.5 Historical Timeline & Route Replay (Web)

_This is a headline thesis feature — make it shine._

- `[MVP]` Per-delivery **breadcrumb trail** drawn on the map (polyline of all pings).
- `[MVP]` **Timeline scrubber**: drag through time and see the dot move; play/pause replay.
- `[V1]` Stop/dwell detection: highlight where the driver was stationary and for how long.
- `[V1]` Trip stats: total distance, duration, average/max speed, number of stops.
- `[V1]` Status events overlaid on the timeline (picked-up, arrived, etc.) as markers.
- `[Stretch]` Compare planned route vs. actual route; flag deviations.

### 4.6 Geofencing & Automated Status (Backend)

_Automating the check call — the core value prop._

Built on PostGIS: every geometric question (containment, distance, validation) is answered by the database; the engine's rules over time are pure functions. See `apps/api/src/deliveries/geofencing/README.md`.

- ✅ **Arrival areas**: a circle around each facility and stop (150 m by default, 50 m to 5 km), or an outline drawn on a map for a large yard. A facility's area is copied to the stops that use it; the stop editor can change its own.
- ✅ **Visits**: the engine records each stay at a stop or company zone (entered, confirmed after 3 minutes, or 1 for zones, and left), ignoring drive-bys, GPS jitter at the edge and out-of-order or late uploads. Visits are facts; nothing retracts them.
- ✅ **Detected arrivals and departures**: on by default per organization (Settings → "Record arrivals and departures automatically"). Only the next stop in plan order; labelled "detected" everywhere; never overwrites a driver's or broker's entry, and a later driver tap confirms it. Completion stays manual. Switched off, visits show in the activity instead.
- ✅ **Warnings** under Needs attention: an arrival tapped far from the stop, and a stop visited while another was next; cleared by a correction or dismissal.
- ✅ **Approach alerts**: a broker notification about 30 minutes before each stop, and optionally (an organization setting, off by default) one email to the people a tracking link was emailed to.
- ✅ **Facility wait times**: the typical stay per facility and stop type (median of the latest 50), shown on the facility and when picking it for a stop.
- ✅ **Detention evidence**: the visit and the points inside the arrival area back each detention charge.
- ✅ **Company zones** (Zones page): yards, rest areas, restricted areas and others, as circles or outlines, with optional notifications on entry and exit; a truck in a restricted zone needs attention.

### 4.7 Notifications & Alerts

- `[V1]` **Push to driver** (Expo push): a new request, a request withdrawn or its delivery cancelled, stops changed on an accepted delivery, and broker messages (one push per thread per two minutes). Lock-screen text names only the load. The app asks for permission on its last onboarding page and shows it in Account; tapping a push opens the request, delivery or chat, and a push about the screen already open refreshes it instead of showing a banner. Sending is behind `PUSH_NOTIFICATIONS_ENABLED`.
- `[V1]` **Alerts to dispatcher**: every member of the delivery's organization who can see its customer is notified when a driver accepts, declines or lets a request expire, a stop is first arrived at, a delivery is completed, proof of delivery is first saved for a stop, a load is running late for a stop, or tracking goes quiet. Nobody is told about their own action. The time-based kinds (expired, running late, location lost) come from a scan every minute that reuses the Needs attention rules and thresholds, so the two never disagree. Each occurrence notifies a person once (for example running late once per stop); notifications are kept 90 days. A member who loses access to the customer no longer sees its notifications, and a pending email to them is not sent.
- `[V1]` In-app notification center (web): a bell in every page's top bar with the unread count, refreshed every minute and on returning to the tab. It opens the inbox (newest first, older on request); choosing a notification marks it read and opens its delivery at the part it is about (the stop, the tracking map or the driver section), and "Mark all as read" clears the active organization's count. The bell shows the unread count and opens on **New**: one line per load with unread notifications, the loads that wait on someone under "Needs you" and the rest under "Updates", each line reading the notification that speaks for the load and how many more it has; a line opens the load, and can be marked read whole without opening it. **All** lists every notification by day. Each load also carries its own: a count chip on its board row and beside its number on the load page (amber while something on it waits on someone) opens that load's updates and marks them read. A `sonner` toast with "View" announces the newest one only when it needs someone to act (request declined or expired, running late, location lost, check-in unanswered); the rest wait in the bell and on the load.
- `[V1]` **Preferences and email**: Settings → Notifications lets each member choose, per kind and per organization, whether a notification reaches their inbox and whether it is also emailed. By default every kind is in the inbox and declined requests, expired requests and running late are emailed. A kind turned off in the inbox is not emailed either. The email uses the inbox's own sentence, links to the delivery and to the settings, and arrives within about half a minute.
- ✅ **Silent wake-up**: a recording phone quiet for 8 minutes gets an invisible push that restores collection and uploads what it holds (at most every 15 minutes); still quiet at 15 minutes, the load needs attention and the driver is asked to check in. Real delivery needs the push credentials connected.
- ✅ **Driver check-in**: when the data cannot say where a load is, the driver is asked to check in: by a dispatcher ("Request check-in" on the delivery and its preview), or automatically for a load running late or gone quiet, at most once an hour per load and not while an answer from the last hour stands. The push has no buttons; the driver app offers the answers (on my way, stuck in traffic, on a break, waiting at the stop, problem, with an optional delay and note) only while the phone is stationary, and reminds the driver once they stop. The answer shows on the delivery and in the late or quiet chip ("driver: on a break"), a note joins the chat, and no reply within 10 minutes tells the organization to call (in the inbox and by email).
- `[Stretch]` Quiet hours; digests.

### 4.8 ETA & Routing Intelligence

- `[V1]` Route + distance + ETA via a directions provider (OSRM self-hosted, Mapbox, or Google).
- `[V1]` Recompute ETA on each significant ping; surface it live on the map and delivery page.
- `[Stretch]` Traffic-aware ETA; historical on-time-performance learning.

### 4.9 Proof of Delivery (Mobile)

- `[V1]` Capture photos at drop-off.
- `[V1]` Signature capture and delivery notes.
- `[V1]` Upload + attach documents to the delivery; visible on the web detail page.
- `[Stretch]` Barcode/QR scan of cargo; required-fields enforcement before "delivered".

### 4.10 Dashboard & Analytics (Web)

- `[MVP]` Dispatch board (`/deliveries`, the post-sign-in landing page by way of `/dashboard`, and the first entry in the dispatch navigation): the loads as a list that fills the window, as a map, or as a schedule over time.
  - **Tabs**, each with the number of loads it lists: Active (every open load, what needs attention first and then the soonest next stop), Needs attention, Today (next stop due today), On site, Needs a driver, To close out and History. A load still being planned is an open load without a driver, never a "draft".
  - **Needs attention** is a queue under its reasons, most urgent first (late, running late, no driver, driver not reporting, messages, stop times to check); a load with several reasons is listed once, under the worst. A load can be snoozed for an hour or until tomorrow from its row; snoozed loads leave the queue and its count until then, and are a click away. A row's driver cell opens the driver's card: who has the load and where their request stands, the truck and trailer (editable there), their phone and email, and from it the load is given to another of the organization's drivers, or taken back from the driver. A load nobody has opens the same card straight on who can take it: the ranked drivers, or for a carrier's load its saved drivers or an email to ask, with when the offer expires. Saving a new email to the carrier's drivers stays in the load page's request dialog. Every action that changes a load from the board asks first (assign or change the driver, take the driver off, snooze, request a check-in, turn off a tracking link).
  - **To close out** lists delivered loads that cannot be invoiced yet: proof of delivery missing, or a detention charge to review.
  - **Filter and search**: a tab is narrowed by its next stop (pickup today, drop-off today, arriving in the next 4 hours, or one of the coming days on the organization's calendar), by how a closed load ended, by one of the organization's own drivers, by carrier and by customer. Search finds a load by its number, customer, customer reference, a stop's name or city, driver, truck or trailer.
  - **Rows** open the load. Each shows the lane, progress, the next stop with why the load needs attention, and the driver, with the one thing that answers it as a button: assign a driver, record an arrival or departure for a truck that is not reporting its position, ask a late driver to check in, open the chat, add the missing proof.
  - **Map layout**: the same loads in a narrow list beside a map of their trucks, drawn as dots that group where they would overlap. Choosing a load on either side marks it on the other, draws its route and opens its card beside the list, so the map is never covered.
  - **Schedule layout**: a week from a chosen day, or one day by the hour (a day of the week opens by the hour from its heading). One row per driver: loads without a driver first and pinned under the heading, then every driver on the roster whether or not they have a load (a free driver is the point), then carriers and outside drivers. Each driver's row says whether they are free or on a load right now, and the toolbar counts the free ones. Each load is a bar as long as its time from first to last stop, coloured by its state, with its number and lane on it or beside a short one; overlapping loads of one driver sit on separate lines. Pressing a bar opens a card with the load's customer, lane and times, from which the load opens and a load nobody has is given a driver. The header's search and Filter stay on the schedule: search finds loads by number, customer, city or driver and drivers by name, and Filter narrows it to one driver or one customer.
  - **New load** opens a small dialog from any page: customer, pickup and drop-off (place, day and time). Nothing is saved until the load is created; it then opens on its own page, where the reference, driver or carrier, rate and everything else are added.
  - An organization without deliveries sees an empty state with "New load" and the setup guide.
- `[MVP]` Load page (`/deliveries/$id`): one load, headed by the lane as its name with the status beside it, the load number (a click copies it) and the customer under it, and the next thing to do as the one main button (add the first stop, assign a driver, record an arrival or departure, complete the load). One sentence under the name says where the load stands; a load that is late or at risk says it in a tinted band, which carries **Notify customer** until the customer was told about that stop. An arrival recorded more than an hour after the stop's window opens on a time to type instead of "now".
  - **Share tracking** shows the customer's link ready to copy (made the first time the dialog opens on a load nobody follows), who opened it and when; a link can be copied again later, emailed to someone as a link of their own, and turned off. The public page states the stop's window, a late load's new arrival time once the customer was given one, and the phone and email the organization chose to show its customers (Settings → For your customers).
  - **Overview** fits the window: the stops, the map and the details side by side. The stop the truck is heading to shows its address and instructions; later stops keep them folded under their city. The map replays the route in place from its footer (play, a line of the recorded time with a tick at each arrival, three speeds), shows company zones as a layer, and opens a saved location's time, driver and accuracy when its dot is clicked. The facts panel has the same titled sections as every record page (driver and equipment with the number to call and the check-in, load, money, the customer's tracking link), each edited from its own Edit in a small dialog.
  - **Documents** holds the uploaded paperwork and the driver's proof of delivery per stop; **Charges** the linehaul, detention and lumper with each stop's wait to review; **Activity** everything recorded on the load under the day it happened, older events on request, narrowed on demand to stops, driver, customer, or documents and charges. Arrivals and departures, good news and problems carry a tinted icon; what the system did by itself (an email sent, tracking started) is a quiet dot. It comes with the signed-in user's unread updates about the load counted on the tab and opened beside the title. Beside it, **Trip** gives the distance, driving and stopped time, the time at each stop, and whose phone tracked the load; with several, each one's part opens alone on the Overview's map.
- `[V1]` Members set to Team customers see every figure (dashboard and analytics, carrier and driver performance) computed over their teams' customers only, labelled as such, with no organization-wide totals.
- `[V1]` On-time delivery %, average transit time, deliveries per driver. A driver account on the organization's roster appears under its roster name and links to its driver page; loads without a carrier stay out of the carrier and margin figures.
- `[V1]` Driver utilization and activity charts.
- `[Stretch]` Exportable reports (CSV/PDF); date-range analytics.

### 4.11 Driver Mobile App (Expo)

- `[MVP]` Login (Better Auth, Expo plugin already configured).
- `[MVP]` "My deliveries" list; accept / start / complete a delivery.
- `[MVP]` Background location streaming while a delivery is active, with clear on/off state.
- `[MVP]` One-tap **hand-off to navigation** (open Google/Apple Maps to the next stop).
- `[V1]` Push notifications for new assignments and status prompts.
- `[V1]` POD capture (photos, signature, notes).
- `[Stretch]` Offline queue: buffer pings and status changes when signal drops, sync on reconnect.

### 4.12 Public Tracking Link _(Stretch)_

- `[Stretch]` Tokenized, read-only page showing a single delivery's live location + ETA, no login.
- `[Stretch]` Expires when the delivery completes; optional customer notifications.

---

## 5. Privacy, Trust & Compliance

Location tracking of people demands explicit design attention. What is built:

- **Consent & scope**: drivers are only tracked **while a delivery they started is recording**; tracking visibly starts and stops with the trip. No 24/7 surveillance. "Near me" reads the phone's position once, rounded to about 1 km, when the driver opens it. On a day with a pickup, the phone itself watches for the driver arriving near it to offer to start; nothing is sent until sharing starts, and automatic start is the driver's own opt-in.
- **Prominent disclosure**: before any system location prompt (onboarding, Account, starting or resuming a delivery, "Near me") the driver app explains what is collected, including in the background, who sees it (the broker and the customers they share a tracking link with) and how long it is kept. "Continue" leads to the system prompt, "Not now" asks for nothing. Account repeats the same words.
- **Transparency**: the driver app always shows whether location sharing is on.
- **Terms acceptance**: every user accepts the published **Terms of Service** and **Privacy Policy** (`/legal/terms`, `/legal/privacy`; organizations also get a **Data Processing Agreement**, `/legal/dpa`). Each document has a version (its effective date); a new version asks everyone again at their next visit. Sign-up records acceptance; Google sign-ups, invited users and existing users meet a blocking review screen on web and mobile.
- **Data retention**: a delivery's recorded route is deleted **three years** after the delivery closes, matching US brokers' record-keeping rule; its trip totals are kept with the delivery. Notifications are kept 90 days.
- **Account deletion**: anyone can delete their account (web Settings → Security, driver app Account, or by email; public instructions at `/legal/delete-account`). Their sign-in and personal details are erased; organizations keep the person's name on their business records. Deletion waits while the person owns an organization or carries a delivery they started, and withdraws their open requests.
- **Organization deletion and export**: an owner can export the organization's records as CSV files and schedule the organization for deletion. It is read-only for 30 days, during which an owner can cancel, then erased with all its files.
- **Access control**: only the driver's own org can see their location; enforced by org scoping on every query. Within the organization, members set to Team customers see only their teams' customers and the loads under them; the API enforces this on every read, not just the web.
- **Minimization**: store what the feature needs (lat/lng/accuracy/time), nothing more. Ranking drivers for a load collects nothing new: it reuses the live position the organization already sees during a load and its own stop records.

---

## 6. Non-Functional Requirements

- **Real-time throughput**: location ingestion must handle many drivers pinging every few seconds. Batch writes; consider an ingestion buffer.
- **Time-series storage**: pings grow fast — index by `(delivery_id, timestamp)`; plan downsampling/archival for history.
- **Offline resilience** (mobile): buffer and replay pings on reconnect.
- **Scalability of fan-out**: many dispatchers watching many drivers — use room/topic-based WebSocket subscriptions, not broadcast-to-all.
- **Observability**: structured logs (already `nestjs-pino`); track ingestion lag.
- **Security**: org-scoped authorization on every endpoint; drivers can only read/write their own deliveries.

---

## 7. Architecture Mapping (fits the existing stack)

The current monorepo already provides most of the foundation. New pieces are called out below.

### Backend (`apps/api`, NestJS + Drizzle + Better Auth)

- **New feature modules** following the existing `users` convention (`controller → service → dto → mapper → schema`):
  - `drivers/` — driver CRUD & status.
  - `deliveries/` — delivery lifecycle, stops, assignment.
  - `tracking/` — location ingestion + real-time gateway.
  - `geofencing/` — arrival/departure detection (can start as a service inside `tracking`).
- **Real-time**: add a NestJS **WebSocket gateway** (`@nestjs/websockets` + socket.io) or SSE for pushing pings and status changes to the web app.
- **Geospatial**: start with plain `numeric` lat/lng + Haversine math in SQL; upgrade to **PostGIS** for §4.6 polygon geofences and spatial indexes.
- **Type-safe contract preserved**: all new routes use `createZodDto` + `@ZodResponse`, then `pnpm generate:api-client` regenerates the typed SDK — the web and mobile apps consume `Deliveries.*`, `Drivers.*`, `Tracking.*` with zero hand-written types.

### Web (`apps/web`, TanStack Start/Router + Query)

- **New features** under `src/features/` mirroring `users/`:
  - `drivers/`, `deliveries/`, `tracking/` (live map), `history/` (replay).
- **New routes** under `src/routes/_protected/`: `deliveries`, `drivers`, `map`, and a `deliveries/$id` detail page.
- **Data fetching**: per-feature `*.queries.ts` key factories + `queryOptions`, mutations in `*.mutation.ts` — exactly the pattern documented in `CLAUDE.md`.
- **Maps**: a map library is a **new dependency decision** — see §7.1.
- **Live updates**: subscribe to the WebSocket/SSE stream and `queryClient.setQueryData` the live location into the relevant query.

### Mobile (`apps/mobile`, Expo)

- **Background location**: `expo-location` + `expo-task-manager`.
- **Push**: `expo-notifications` (Better Auth Expo plugin already set up).
- **Same typed SDK** from `@roadvant/api-client`.

### 7.1 Key third-party decision — Maps & Routing

Pick one early; it affects web + mobile:

| Option | Map tiles | Routing/ETA | Notes |
| --- | --- | --- | --- |
| **MapLibre GL + OSM tiles + OSRM** | Free/open | Self-host OSRM | Best for a thesis: no vendor lock-in, fully open-source story. More setup. |
| **Mapbox** | Paid (free tier) | Directions API | Great DX, generous free tier, easiest polish. |
| **Google Maps** | Paid | Directions API | Familiar, but heavier licensing and cost. |

**Recommendation:** **MapLibre GL** for rendering + **OSRM/Mapbox** for routing — the open-source path is a stronger thesis narrative and avoids cost. Decide before building §4.4.

---

## 8. Delivery Roadmap (build order)

> Each phase is demoable on its own. Ship vertically (API → web → mobile) per phase.

### Phase 0 — Foundation ✅ (largely done)

Auth, roles, user management, dashboard shell, mobile scaffold, type-safe API pipeline.

### Phase 1 — Drivers & Deliveries (no tracking yet) `[MVP]`

- Driver CRUD + `driver` role.
- Delivery CRUD, stops, assignment, status lifecycle + event log.
- Delivery & driver list/detail pages on web.
- Mobile: login, "my deliveries", accept/start/complete.
- **Demo:** create → assign → driver accepts and completes, all without a map.

### Phase 2 — Live Tracking `[MVP]`

- Mobile background location streaming.
- Ingestion endpoint + WebSocket/SSE.
- Live map with moving driver dots; delivery detail shows current location.
- **Demo:** watch a driver move across the map in real time.

### Phase 3 — History & Replay `[MVP → V1]`

- Store full breadcrumb per delivery.
- Route polyline + timeline scrubber + playback.
- Trip stats and dwell detection.
- **Demo:** replay a completed delivery's exact route over time. _(Thesis centerpiece.)_

### Phase 4 — Automation & Alerts `[V1]`

- Geofences around stops; auto arrival/departure + auto status.
- ETA computation and "late" detection.
- Push to driver on assignment; alerts to dispatcher on key events.

### Phase 5 — Proof & Polish `[V1]`

- POD capture (photos, signature, notes).
- Analytics (on-time %, utilization).
- Multi-stop, org scoping hardening.

### Phase 6 — Stretch

- Public customer tracking link, offline queue, recurring loads, PostGIS, traffic-aware ETA, exportable reports.

---

## 9. Out of Scope (explicitly, for the thesis)

- Billing, invoicing, and accounting.
- ELD / hardware telematics integration (phone GPS only).
- Load boards / marketplace / carrier sourcing.
- Native mobile beyond Expo; complex offline-first sync.
- Enterprise SSO, SOC2-grade compliance tooling.

---

## 10. Glossary

- **MacroPoint** — the incumbent freight-visibility platform this project emulates in miniature.
- **Load / Shipment** — synonyms for a **Delivery** in freight terminology.
- **Check call** — the manual phone call to a driver asking "where are you?" — the thing Roadvant automates.
- **Breadcrumb** — the trail of stored GPS pings that reconstructs a route.
- **Geofence** — a virtual boundary used to detect arrival/departure automatically.
- **Arrival area** — a place's geofence: a circle around its position (150 m by default) or an outline drawn around it.
- **Visit** — the geofence engine's record that a tracked truck stayed inside a stop's or zone's arrival area, from when it entered to when it left.
- **Detected (arrival/departure)** — a stop time recorded from a visit rather than tapped or entered; labelled as detected and correctable like any other.
- **Zone** — a place the company itself cares about (its yard, a rest area, an area trucks must keep out of), watched for every tracked truck.
- **Check-in** — a "where are you?" asked of the driver of an active load, by a dispatcher or automatically; open until the driver answers, it expires unanswered after 10 minutes or is voided when the load closes or the driver is released.
- **Stopped en route** — a truck that has stayed within 150 m of one place for at least 20 minutes, away from every stop and company zone, judged from a recent location.
- **Off route** — a truck more than 8 km from the route of its current leg for at least 10 minutes.
- **Dwell** — time spent stationary at a stop.
- **POD** — Proof of Delivery (photos, signature, notes).
- **ETA** — Estimated Time of Arrival at the next stop.
- **Customer** — the business an organization moves a delivery for (the broker's client); every delivery has one.
- **Customer location** — one of a customer's facilities (distribution center, plant, store). Picking it fills a stop's address, zone and instructions; the stop keeps its own copy.
- **Customer contact** — a person at a customer (shipping, receiving, billing or other), suggested as a recipient when sharing tracking.
- **Delay notice** — an email to a customer's contacts when a load runs late, sent by a dispatcher or, where the organization switched it on (Settings, off by default), automatically once per late stop: the new ETA at the next stop (or the time the dispatcher expects the truck while it is not reporting), an optional note and, if chosen, a tracking link per recipient. The load page shows whether the customer has been told about the current delay.
- **Document archive** — one ZIP of a load's uploaded documents and the driver's proof photos, downloaded from the load page.
- **Carrier reference** — the trucking carrier's own number for a delivery.
- **Driver request** — an assignment offered to a driver by email; pending, accepted, declined, revoked or cancelled.
- **Roster driver** — one of the organization's own drivers, saved with contact and equipment details; a load run by one has no carrier, and its driver request goes to their email. Shown as "Drivers" in the web app.
- **Home base** — where a roster driver is based, saved on their profile; the last fallback for where they start from when ranking drivers.
- **Driver origin** — where a roster driver is ranked from for a pickup: the end of the load they are on, their most recent drop (within five days) or their home base; unknown when none applies.
- **Availability** — whether a roster driver is free, has a pending request, or is on a load, derived from their open loads when read.
- **Profile picture** — the square photo a broker or driver uploads for themselves; shown wherever they appear to their team, and to brokers on a delivery the driver accepted.
- **Accessorial** — a charge on a delivery beyond the line-haul rate. Roadvant tracks two kinds: **detention** (billable waiting time at a stop beyond the free time) and **lumper** (a fee paid for unloading help). Each is pending, approved, waived or billed.
- **Notification** — a message to one person about one event on a delivery, in one organization; unread until opened. Broker kinds: request accepted, declined or expired; stop arrived; delivery completed; running late; location lost; proof uploaded; approaching a stop; arrival tapped far from the stop; entered or left a zone; a driver answered a check-in or did not reply.
- **Terms acceptance** — a user's recorded agreement to the current versions of the Terms of Service and Privacy Policy; a new version asks again.
- **Location disclosure** — the screen shown before any system location prompt that says what the driver app collects, who sees it and how long it is kept.
- **Route retention** — how long a delivery's recorded route is kept after the delivery closes: three years, then the route is deleted and its trip totals stay.
- **Account deletion** — erasing a person's Roadvant account; their name stays on organizations' business records, everything else personal is erased.
- **Organization deletion** — an owner scheduling their organization to be erased after a 30-day, cancellable grace period during which it is read-only.
- **Data export** — an owner's ZIP of the organization's records as CSV files, kept for seven days.
- **Team** — a group of an organization's people and the customers they work.
- **Customer access** — a member's setting for which customers they see: **All customers**, or **Team customers** (only their teams' customers). Owners and managers always see all.
- **Customer scope** — the customers a member sees under their customer access, applied by the API to every customer and load read.
- **Setup guide** — the first-run checklist on the deliveries list that walks a new organization to its first tracked delivery; progress is derived from existing records, and only its dismissal is stored.
