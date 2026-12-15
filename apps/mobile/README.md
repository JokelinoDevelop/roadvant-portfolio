# Driver app

Drivers use this Expo app to respond to loads, share location during a trip and record delivery progress. The [tracking sync loop](src/features/driver/tracking/tracking-sync.ts) drains pending stops and location points when connectivity returns.

## Run locally

Start the API using the [repository setup guide](../../CONTRIBUTING.md). From the repository root, copy the mobile template and build for your platform.

```sh
cp -n apps/mobile/.env.template apps/mobile/.env
pnpm --filter @roadvant/mobile ios
# Or use the Android emulator
pnpm --filter @roadvant/mobile android
```

Set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_WEB_URL` before building. The defaults target localhost for the iOS simulator. The standard Android emulator reaches the host at `10.0.2.2`. On a physical device use reachable host addresses and bind the API with `DEV_BIND_HOST` on a trusted network. Expo public variables are embedded in the app. Keep credentials out of them.

Use a development build for native features. Run `pnpm --filter @roadvant/mobile start` to restart Metro and `pnpm --filter @roadvant/mobile test` for tests. Run the EAS commands below from `apps/mobile`.

## Push notifications

Drivers get pushes for new requests, withdrawn loads, changed stops, broker messages and check-ins (`src/features/notifications/`). They need a development or store build: Expo Go does not receive pushes on Android, and nothing registers without an EAS project.

1. Link the app to an EAS project: `pnpm exec eas init`. This writes `extra.eas.projectId` to the app config, which the app needs to obtain an Expo push token.
2. Add push credentials: an APNs key for iOS (`pnpm exec eas credentials`, iOS, Push Notifications) and an FCM V1 service account key for Android (upload it under the project's credentials on expo.dev).
3. Build a development client: `pnpm exec eas build --profile development --platform ios` (or `android`), or `pnpm ios` / `pnpm android` locally.
4. Turn sending on in the API: `PUSH_NOTIFICATIONS_ENABLED=true` in `apps/api/.env`, plus `EXPO_ACCESS_TOKEN` if the Expo project enforces push security.

The app asks for permission on the last onboarding page and in Account. Without permission or a project id it skips registration, and the rest of the app works the same.

## Check-ins and silent wake-ups

A **check-in** asks the driver where they are (`src/features/driver/check-in/`). Its push carries no action buttons; the delivery screen shows a banner without any push and offers the answers only once the phone has held its place for 50 seconds: no fix faster than 2 m/s in the last minute and every position within 30 m. A parked iPhone sends no new fix, which itself means it has not moved. A reported speed of 0 alone never counts (Android reports 0 for fixes without a speed), and a red light is too short. While it moves the sheet only says it will ask later, and the background location task posts one local notification once the phone stops. An answer is retried with the same command id, so it records once.

A **silent wake-up** is a data-only push the API sends when a recording session has been quiet for 8 minutes (at most every 15 minutes). The background notification task (`tracking-wake-task.ts`, registered with `enableBackgroundRemoteNotifications`) restores native collection if it was lost, takes one fix and uploads, only for the session this phone records for the signed-in driver; it never starts tracking. Its limits:

- iOS throttles silent pushes (Apple advises two or three an hour) and does not deliver them to an app the driver force-closed.
- Android battery restrictions can hold them back; the onboarding's "Battery: Unrestricted" step is what lets them through.
- A cold background launch has no loaded session, so the wake is ignored there and the check-in after a lost location covers it.

Wake-ups and real push delivery are verified only on a device with push credentials connected (see above).

## Location near stops and pickups

While a delivery records, the phone watches its remaining stops as OS regions (`src/features/driver/tracking/tracking-proximity*.ts`): 2 km around each, at most 20 because iOS monitors no more (Android allows 100). Inside one, collection switches from one balanced-accuracy fix a minute to a high-accuracy fix every 15 seconds and uploads what is waiting at once; it switches back on leaving, or 30 minutes after departing a stop the phone is still near. Before the first start, today's first pickups are watched (5 km) to ask the driver to start sharing, or to start it when the driver turned on "Start sharing near pickup" in Account. A start from a launch the OS made in the background waits for the app to have its session, so it asks instead. Region monitoring needs "Always" location; without it nothing is watched and recording works as before.

**Battery.** Region monitoring itself is cheap (the OS uses cell and Wi-Fi changes, not continuous GPS). The cost is the precise mode: high-accuracy GPS every 15 seconds keeps the GPS radio on, roughly 4 to 8 times the drain of the normal mode while it lasts, which is the 10 to 40 minutes a truck spends approaching, at and leaving a stop. Over a typical day with three or four stops that adds about an hour or two of precise sampling. These are estimates; measure on a device (Xcode Energy Log, Android Battery Historian) before relying on them, and confirm that precise mode ends after leaving a stop.
