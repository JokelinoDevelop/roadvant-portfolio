# Development seed guide

Run `pnpm db:seed` from the repository root with `POSTGRES_SEEDING=true` and a valid `SEED_DEMO_PASSWORD` configured locally. The existing seed **resets the database**, including sessions; sign in again afterward. Production seeding is blocked.

To bring an older seed up to date without wiping it, run `pnpm db:seed:refresh` (see [Freshness](#freshness)).

All eight seeded users share `SEED_DEMO_PASSWORD`. The admin retains the configured `ADMIN_EMAIL` and `ADMIN_PASSWORD`; its display name is derived from the email's local part. Passwords are never printed by the seed.

## Accounts

- **Olivia Bennett** — `olivia.bennett@cedarridge.test`: broker at Cedar Ridge Freight (Team customers, Retail desk) and owner of Blue River Logistics.
- **Marcus Reed** — `marcus.reed@cedarridge.test`: manager in both organizations.
- **Sophie Turner** — `sophie.turner@cedarridge.test`: dispatcher at Cedar Ridge Freight (sees no carrier pay; All customers, on no team).
- **Grace Kim** — `grace.kim@cedarridge.test`: accounting at Cedar Ridge Freight (All customers, on no team).
- **Daniel Carter** — `daniel.carter@cedarridge.test`: verified main driver; **23 Requests, 6 Active, 23 History**.
- **Maya Patel** — `maya.patel@blueriver.test`: verified second driver; **2 Requests, 1 Active, 1 History**. One pending request was reassigned away from Daniel.
- **Lucas Morgan** — `lucas.morgan@cedarridge.test`: unverified driver; **0 visible Requests, 1 Active, 1 History**. One matching pending request becomes visible after email verification.
- **Emma Brooks** — `emma.brooks@cedarridge.test`: verified driver with empty lists.

The busy day adds 19 **fleet drivers** (for example Ray Holt, `ray.holt@cedarridgefreight.test`, and Wade Collins, `wade.collins@lonestarfreight.test`): verified accounts without a password, so nobody signs in as them; the seed plays their phones. They are not printed with the login emails. Each has ninety days of completed loads behind them ([History](#history)).

Drivers have no organization memberships. Accepted work belongs to its matched user ID; pending requests match verified email. These replace the former demo email addresses.

The `.test` email addresses do not deliver to real inboxes. To exercise Lucas's OTP journey, use the project's local mail capture setup. The seed itself sends no email and queues no dispatches. Stored sent/failed dispatch rows represent historical seed state.

Team settings list open invitations: `priya.shah@cedarridge.test` (dispatcher) for Cedar Ridge Freight and `nina.costa@blueriver.test` (dispatcher) for Blue River Logistics, each expiring 48 h after it was sent. Cedar Ridge Freight also has an expired invitation (`jordan.lee@cedarridge.test`, broker) and a withdrawn one (`alex.romero@cedarridge.test`, accounting) in the database, which the list hides. None names a seeded user.

## Teams

Cedar Ridge Freight works in two teams (Team page → Teams):

- **Retail desk**: Olivia Bennett; customers Hearthland Retail Supply, Prairie Home Supply, Riverbend Appliance Co. and Gulf Coast Building Products.
- **Food and paper desk**: Marcus Reed (a manager, so the team does not limit what he sees); customers Pacific Shelf Foods, Magnolia Paper Co., Ozark Fresh Foods and Coastal Import Partners.

Olivia is set to Team customers, so in Cedar Ridge Freight she sees only the Retail desk's customers and loads (most of the busy day; use Sophie Turner to see every truck); Pacific Shelf Foods loads such as `CRF-10303` and `CRF-10306` are hidden from her, and her analytics count only her desk. Granite State Hardware is on no team, so the Customers page tells owners and managers it is invisible to Team customers members. Priya Shah's open invitation joins the Food and paper desk with Team customers access; Jordan Lee's lapsed one named the Retail desk. The team activity log has the teams' creation, their customers, Olivia joining and her access change. Blue River Logistics uses no teams.

## Driver walkthrough

Daniel's Requests and History each span two pages at the mobile page size of 20. His workload includes deliveries from both broker organizations.

- `CRF-10482`: pending request with a failed historical email attempt. Inbox visibility does not depend on email delivery status.
- `BLR-20491`: ordinary pending load for acceptance.
- `CRF-10492`: ordinary pending load for decline.
- `CRF-10493`: two pickups followed by a drop-off.
- `CRF-10494`: longer shipping instructions.
- `BLR-20495`: receiving stop with missing optional fields and no appointment.
- `CRF-10496`: pickup with only an appointment start.
- `CRF-10497`: drop-off with only an appointment end.
- `CRF-10498`: appointment window crossing local midnight.
- `CRF-10484`, `BLR-20531`, `CRF-10532` through `CRF-10534`, and `BLR-20535`: accepted active work. `CRF-10484` is underway with dispatcher-recorded pickup progress; the other five loads are booked ahead.
- `CRF-10485` and the 22 loads numbered `CRF-103xx` / `BLR-203xx`: completed accepted work, with past appointments and milestones.
- Cedar Ridge Freight has detention configured ($75/h after 2 h free, rounded down to 15 m). `CRF-10485`'s drop-off waited 3 h 45 m, so it carries a pending $131.25 detention charge and shows **Detention to review** in Needs attention.
- `CRF-10486`: cancelled load with a revoked request; invisible to Daniel.
- `CRF-10472`: previously declined request; invisible to Daniel.
- `CRF-10478`: Daniel's old request is revoked; only Maya sees the new pending request. Both requests and their activity remain available to the dispatcher.
- `CRF-10483`: request for `noah.williams@redwoodtransport.test`, an external recipient with no seeded login; invisible to all seeded drivers.
- `CRF-10479` and `CRF-10480`: Daniel and Maya accepted, then gave the load back. Both loads await a driver again (`CRF-10479` picks up within 24 h, so it shows **Needs a driver**), and the broker's give-back email was sent for Daniel and failed after three attempts for Maya.

Use dispatcher web actions while a detail screen is open on mobile to exercise completion, cancellation, revocation, or reassignment, then pull to refresh. To exercise accept/decline on mobile, the spec's decision UI must be implemented first; seed data does not add those controls.

## Carriers

Cedar Ridge Freight hires six carriers (MC/DOT numbers are fictional): **Lone Star Freight Lines** (Daniel Carter, Lucas Morgan and Hector Ruiz; own detention terms of $50/h after 2 h), **Blue River Carriers** (Maya Patel's address-book entry; her Cedar Ridge loads run as an own driver), **Redwood Transport** (Noah Williams), **Great Lakes Haulers** (Emma Brooks; 3 h free, rate mirrors the customer), **Redline Logistics** (blocked) and **Summit Express** (archived). Blue River Logistics has Blue River Carriers and Redwood Transport.

The busy day's carrier drivers are in their carriers' address books too: Wade Collins, Luis Garza and Bobby Fields (Lone Star), Kevin Brandt and Megan Walsh (Great Lakes), Arjun Mehta and Colleen Shaw (Redwood) and Derek Simmons (Blue River Carriers).

Each load offered to a driver belongs to that driver's carrier unless an own driver runs it, every third unoffered draft waits on Great Lakes Haulers, and the rest have no carrier yet. Carrier rates are about 85% of the customer rate; accepted loads carry truck and trailer numbers. `CRF-10485` also owes Lone Star Freight Lines $87.50 of detention, calculated from the same taps under its own terms (1 h 45 m at $50/h after 2 h free), pending review. Requests record their carrier, and loads carry their carrier's terms.

## Own drivers

Cedar Ridge Freight also runs trucks of its own (Drivers page; the busy day's own drivers, Ray Holt to Hannah Sato with trucks `T-140`–`T-150`, are listed there too): **Maya Patel** is on `CRF-10542` (her loads `CRF-10541`–`10543` have no carrier, and `CRF-10543` gives her a completed load for performance), **Lucas Morgan** has a pending offer on `CRF-10551` (his other loads stay with Lone Star), **Emma Brooks**, **Jamal Reed** and **Diego Santos** are free, and **Tony Alvarez** is archived. Each has truck numbers that the loads carry. Blue River Logistics has **Priya Shah**, so tenant isolation has something to hide.

For the nearest-driver ranking, `CRF-10561` is an own-driver load waiting for a driver, picking up in Joliet the day after tomorrow for Atlanta (send a request from the deliveries list). Ranked for it: Emma dropped `CRF-10562` in Joliet yesterday, Maya finishes `CRF-10542` in Joliet, Lucas has only a home base in Gary, Indiana, Jamal's last drop (`CRF-10563`) was in Phoenix and is too far to make the window, and Diego has no location at all.

## Customers

Each lane belongs to one customer per organization, so a load's customer follows from where it picks up, and every stop planned from a facility links to that customer's saved location (hand-typed minimal stops, such as `BLR-20495`'s receiver, link to none).

- Cedar Ridge Freight: **Hearthland Retail Supply** (Atlanta–Joliet; billing address, net 30, credit limit, four contacts including an archived one, and an archived former cross-dock), **Prairie Home Supply** (Dallas–Aurora), **Pacific Shelf Foods** (Ontario–Phoenix and Stockton–Salt Lake City; its own detention terms of $90/h after 3 h), **Riverbend Appliance Co.** (Memphis–Indianapolis and Nashville–Louisville), **Gulf Coast Building Products** (Houston–Oklahoma City and Laredo–San Antonio), **Ozark Fresh Foods** (Kansas City–Columbus) and **Coastal Import Partners** (Savannah–Charlotte). **Granite State Hardware** books nothing yet; its three locations are pending, unresolved and failed geocoding. **Magnolia Paper Co.** is archived.
- Blue River Logistics: **Westbridge Wholesale** (Atlanta–Joliet and Dallas–Aurora) and **Northgate Grocers** (Ontario–Phoenix).

## Busy day

Cedar Ridge Freight's dispatch board has a working day laid out around the moment the seed ran: appointments land on the quarter hour, and drive times follow the road distance at about 55 mph, so a truck's taps, trail, ETA and windows agree. Loads `CRF-10601`–`CRF-10623`; run the seed (or the refresh) during US working hours for "today" to cover them, since the board counts the organization's day in Chicago time.

- **Seventeen trucks reporting now**, each with its own fleet driver, plus Daniel on `CRF-10484` and Lucas on `CRF-10552`:
  - driving empty to a pickup after delivering earlier today: `CRF-10601` (Ray Holt, after `CRF-10613`), `CRF-10602` (Wade Collins, after `CRF-10619`; **late** for the pickup by under half an hour) and `CRF-10603` (Luis Garza, after `CRF-10620`);
  - at a pickup: `CRF-10604` (Ontario), `CRF-10605` (Kansas City, waiting over an hour and a half) and `CRF-10606` (Riverbend: picked up in Memphis, now at the second pickup in Nashville, then Louisville);
  - on the road: `CRF-10607` (Gulf Coast: Laredo, dropped in San Antonio, on to Houston), `CRF-10610`, `CRF-10615` and `CRF-10617` close to the receiver, `CRF-10616` and `CRF-10618` mid-lane, and `CRF-10611` taking her break at the Mattoon truck stop right now;
  - **running late** (the window closes before the ETA): `CRF-10608` (Atlanta–Joliet) and `CRF-10609` (Stockton–Salt Lake City);
  - at the receiver: `CRF-10612` (Indianapolis) and `CRF-10614` (San Antonio).
- **Delivered today**: `CRF-10613`, `CRF-10619` and `CRF-10620`, with their trips tracked.
- **Waiting for a driver**: `CRF-10621` picks up in Houston in three hours with no offer (**Needs a driver**); `CRF-10622` and `CRF-10623` have pending offers to own drivers Oscar Reyes and Hannah Sato, so the board names them.
- The late loads elsewhere on the board are older scenarios: `CRF-10542` (Maya's quiet phone) and `CRF-10552` (Lucas, parked) are late for their pickups by about two hours.

Trails follow each lane with a gentle bend and a pace that rises and falls; trucks on legs over five hours of driving take a half-hour break at their lane's rest stop. Nothing calls a routing or geocoding service: positions, distances and ETAs are computed from the fixture coordinates.

**Lanes and freight.** Twenty markets form ten lanes, one freight profile each: Atlanta–Joliet, Dallas–Aurora, Ontario–Phoenix, Memphis–Indianapolis and Nashville–Louisville (dry van), Houston–Oklahoma City (flatbed), Laredo–San Antonio (step deck), Kansas City–Columbus and Stockton–Salt Lake City (reefer), and Savannah–Charlotte (power only).

**Zones.** Ten company zones: the drop yard, the I-20 rest area and downtown Atlanta (restricted) from before, rest stops on six lanes (Elizabethtown, Perryton, Blythe, Paducah, Mattoon, Austin) and the Savannah drop yard. The busy day's breaks are recorded as zone visits, one still open.

## History

The fleet drivers' **ninety days of completed loads**, `CRF-11001` onward in pickup order (about 250 loads, some 20 a week), give the analytics charts and the driver, customer, carrier and lane tables a shape. Each driver has 12 to 15, mostly on their busy-day lane and every other one on two more lanes, so all ten lanes and seven customers have traffic; carrier drivers' loads belong to their carrier and own drivers' run on the organization's trucks, so every own driver's page (Drivers → a driver) shows a record.

- About **nine in ten stops are on time**, both pickups and drop-offs, over 30 and 90 days. A few pickups run late, and the delay carries to the receiver unless dispatch rebooked its window (half the time); a few drop-offs are late from delays on the road. Every fleet driver has at least one late stop.
- Some stops kept the truck **more than two hours**, mostly at receivers, so they carry detention. Charges on loads completed more than ten days before the seed are billed to the customer (and paid to Lone Star Freight Lines under its own terms), those three to ten days old are approved, and anything newer waits for review; with the named scenarios, `CRF-10485` alone shows **Detention to review**.
- History ends a day and a half before the seed for drivers on a load today. Oscar Reyes and Hannah Sato, who only hold offers, finished their last load six days back, so the nearest-driver ranking for `CRF-10561` still places nobody at a recent drop of theirs.

Outcomes come from a fixed-seed generator, so for a given seed moment the history is identical; nothing in it tracks a phone, chats or uploads beyond the POD and paperwork every completed load carries.

## Tracking, chat and proof of delivery

- `CRF-10484` is live: Daniel's phone has tracked since before pickup, the last fix is a minute old, and a routed estimate to Joliet is stored. A public link is open at the URL the seed prints (`/t/seedDemoLiveTrackingCRF10484ReceiverDock000`); a second link was revoked. Its chat has an unread driver message, so it shows **Unread messages** for Olivia.
- `CRF-10542` (Maya): her phone went quiet 40 minutes ago after she waited at the pickup without tapping arrival, so it shows **No location** and the missed-arrival hint. Maya has not read the dispatcher's check-in.
- `CRF-10485` finished about four and a half hours before the seed ran, before Daniel started tracking `CRF-10484`, so his trips never overlap. It has two tracking sessions with a gap (location permission lost, then restarted), a fully read and now read-only chat, complete POD, a pending **lumper** charge with its receipt, a lumper receipt document, a deleted superseded rate confirmation and an upload still in progress. A link shared with accounts payable keeps working for a week after completion.
- Completed loads have POD for every stop: the BOL photo at pickup; the signed BOL, signature, cargo photo and receiver at the final drop-off. `CRF-10308` (damaged) and `CRF-10310` (short) record exceptions. `CRF-10543` has no POD and `CRF-10307` lacks its final drop-off, so both show **Missing POD**. A cargo photo on `CRF-10484` is still uploading.
- Every load a driver currently holds or completed has a rate confirmation; completed ones add the signed BOL and, when rated, an invoice. The give-back loads `CRF-10479` and `CRF-10480` have none until they are rebooked.

## Accessorial review states

Beyond `CRF-10485`'s pending charges and the settled [history](#history), four of Daniel's completed Cedar Ridge loads waited at the receiver and cover each settlement path: `CRF-10302` approved (plus an approved lumper), `CRF-10303` billed to the customer and paid to the carrier, `CRF-10304` adjusted then approved (its carrier charge approved too), and `CRF-10306` waived. `CRF-10303` and `CRF-10306` are Pacific Shelf Foods loads, priced with that customer's own terms.

## Object storage

After the database commits, the seed replaces everything under `proof-of-delivery/` and `delivery-documents/` in the configured bucket with a small placeholder photo or PDF for each seeded file, so they open in the apps. If storage is unreachable the database seed still completes and prints a warning; start object storage (`pnpm dev` does) and reseed. Tracking commands, auth sessions and verification codes are runtime state and are not seeded.

## Freight data and repeatability

The dataset contains 370 deliveries: the original admin and driver scenarios, 23 busy-day loads and 254 history loads. Load numbers use the company prefixes `CRF` and `BLR`; organization slugs are `cedar-ridge-freight` and `blue-river-logistics`. Scenario labels live in this guide rather than in the displayed data.

Names, routes, references, and instructions are curated fictional examples at real US freight markets, with addresses, coordinates in each market's industrial district and IANA time zones kept together. Loads use descriptions, weights and pallet counts that fit their lane's freight profile, and pickup/receiving instructions. A long shipping address exercises line wrapping.

Scenario contents repeat across runs: for a given seed moment the data is identical, and nothing is random apart from database IDs and credential hashes. Times are relative to the seed run: requests have future appointments, active loads are underway or booked ahead, and completed loads have past milestones. Reseeding restores the original counts after decisions change them.

## Freshness

Every seeded time is relative to the moment the seed ran, so after a day the trucks have gone quiet and today's windows are yesterday's. `pnpm db:seed:refresh` moves every time in the database forward by the time since the seed ran, in one transaction, without wiping anything: timestamp columns in every table (instants inside activity and notification JSON too), except runtime tables the seed never writes (sign-in sessions and codes, the phone's command log, push registrations, exports, idempotency records). Afterwards the database reads as if seeded just now; sessions stay valid.

It finds the seed moment from Cedar Ridge Freight's founding date (always a year before the seed moment) and refuses wherever `pnpm db:seed` refuses: in production, without `POSTGRES_SEEDING=true`, or without a valid `SEED_DEMO_PASSWORD`. Rows added after the seed (by trying the apps) move by the same amount.

## Fleet simulator

`pnpm simulate` drives the seeded drivers through the API over time: they accept requests, drive their lanes posting positions, tap arrivals and departures, message dispatch, save proof and complete loads, so the dispatch board moves. Options, behaviours and what simulated time can and cannot show: [apps/api/scripts/simulator/README.md](../apps/api/scripts/simulator/README.md).
