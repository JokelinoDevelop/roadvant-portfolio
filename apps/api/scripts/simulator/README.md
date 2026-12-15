# Fleet simulator

`pnpm simulate` plays the drivers of the demo company through the real API over time, so the web app can be watched and tested while loads move. Local development only: it refuses an API that is not on this machine, and refuses wherever `pnpm db:seed` refuses (production, no `POSTGRES_SEEDING=true`, no valid `SEED_DEMO_PASSWORD`).

```bash
pnpm db:seed                                   # or pnpm db:seed:refresh for an older seed
pnpm simulate --api http://localhost:3000
```

| Option | Default |  |
| --- | --- | --- |
| `--api <url>` | `http://localhost:3000` | The API to drive: localhost, `127.0.0.1`, `::1` or one of this machine's addresses |
| `--speed <n>` | `60` | Simulated minutes per real second (60: one real second is one simulated minute) |
| `--drivers <n>` | all | Play only the first n drivers (sorted by email) |
| `--duration <hours>` | `24` | Simulated hours to run |
| `--seed <number>` | `1` | Same seed, same behaviours, waits, speeds and dwells |
| `--scenario <name>` | `mixed` | `mixed`, or one behaviour for every driver |

Ctrl+C stops after the current call. Running again picks every load up from its state on the server: an untracked load waits to set off, a stop arrived at but not left is a dwell, and otherwise the truck drives on from its last reported position, on the same location session (each driver's simulated phone keeps one installation id).

## What it does

It signs in as the seed dispatcher (Sophie Turner) only to find which drivers hold a load or an offer on the deliveries list. Each driver then signs in on their own: the walkthrough drivers with `SEED_DEMO_PASSWORD`; the busy day's fleet drivers, who have no password, through Better Auth's admin impersonation as `ADMIN_EMAIL`. Every driver action goes through the same endpoints the phone calls, through `@roadvant/api-client`; nothing writes to the database.

For each driver, in simulated time:

1. Opens each pending request (marking it seen) and, 5 to 40 minutes later, accepts it (a decliner declines).
2. Takes the accepted load that is already underway, else the one that picks up soonest, and sets off early enough to meet the pickup appointment at 55 mph. An open location session left by another phone (the seed's) is closed with `device_recovery`, as on a new phone, and a new one starts.
3. Drives each leg along a gently bent line between the stops at about 55 mph, varied by up to 12% each minute, and posts one fix per simulated minute, one point per upload as the phone does when online (a held backlog goes up in batches of up to 500). No routing or geocoding service is called.
4. Taps arrival on reaching a stop, dwells 30 to 90 minutes, taps departure, and drives on. After the last departure it saves proof of delivery for the final stop (a photo plus the record) and completes the load, then takes the next one. An idle driver checks for new requests every 30 minutes.
5. Answers a dispatcher's check-in while standing at a stop, or right after a quiet phone comes back.

One line per event: elapsed and simulated time (UTC), driver, load number, what happened. A summary of counts and API errors closes the run. Passwords, cookies and tokens are never printed.

## Behaviours

| Behaviour | What the driver does |
| --- | --- |
| `normal` | On time |
| `slow` | Plans at 55 mph but drives at about 38, so arrives late |
| `quiet` | Once per load, on a leg of an hour or more, the phone stops reporting for 30 to 60 minutes; the fixes are kept and uploaded together when it resumes |
| `forgetful` | Reaches each stop but taps arrival 20 to 60 minutes later |
| `decliner` | Declines requests instead of accepting them |
| `chatty` | Messages dispatch once on the loaded leg |

`mixed` gives each driver one behaviour from their email and the seed (normal most often).

## Simulated time and the API's clock

The API only accepts real timestamps: taps are stamped with server time and a fix more than two minutes in the future is refused. So at any speed above 1, a simulated hour happens in less than a real hour, and everything the API measures in real time runs short:

- dwell times, detention and "on site" durations are a sixtieth of the simulated ones at speed 60;
- quiet gaps last under a real minute, so "No location" (15 real minutes) and the silent wake-up (8) never trigger;
- the geofence engine confirms a visit after 3 real minutes inside the arrival area, so detected arrivals do not happen and forgetful drivers stay untapped;
- implied speeds between fixes are far above 200 km/h, so the trip summary discards the points as GPS spikes;
- late and running late compare the API's real clock with the appointment, so only loads already late in the seed show as late.

Run `--speed 1` (or 2 to 4) to see those features react to the simulation as they would to real trucks.

## Limits

- Proof photos need object storage. When the upload link is unreachable the photo stays pending and is counted in the summary; the proof record is saved anyway.
- Fixes held by a quiet phone are lost if the simulator is stopped before the phone reports again.
- An address with no account (the seed's external recipient) is skipped.
