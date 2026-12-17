

# Fieldnote — Offline Visit Log

A mobile-first field visit logger for agents visiting local shops. Visits are written to a persistent SQLite database on the device before any synchronization is attempted.

## Features

- Log a shop, one of five outcomes, and an optional note.
- Attach an optional shop front photo from the gallery or camera; the app copies it into persistent local document storage.
- View today's visits, visit time, and sync status.
- Save visits without internet access and retain them across app restarts.
- Detect network changes, sync pending visits on launch/reconnect, and retry manually.
- Keep failed records in SQLite for a later retry.

## Technology

- Expo SDK 58 / React Native 0.88 with TypeScript
- `expo-sqlite` for durable local storage
- `expo-image-picker` and `expo-file-system` for optional image capture/selection and persistent local copies
- React Navigation native stack for the two screens
- NetInfo for connectivity detection
- Jest with Expo preset for service and repository tests

This repository was supplied as an Expo project, so the implementation stays in that existing setup instead of converting it to React Native CLI. Expo generates native projects through its normal build workflow; SQLite and NetInfo require a development build if they are not included in the installed runtime.

## Prerequisites

- Node.js compatible with Expo SDK 58
- npm
- iOS Simulator, Android emulator, or a development build on a device

## Install and run

```sh
npm install
npx expo start
```

Open the project in Expo Go for SDK 58 or a compatible development build. If an Android device connected over USB cannot reach Metro over the local network, use:

```sh
npx expo start --localhost
```

Custom development builds need to be rebuilt after adding the image picker module and its permission configuration. If using generated native projects, Expo can create/run them with `npx expo run:ios` or `npx expo run:android`. The app is designed for iOS and Android; browser storage is not configured as a supported deployment target.

## Checks

```sh
npm test
npm run typecheck
npm run lint
```

## Manual offline check

1. Start the app, then enable airplane mode.
2. Open **Log a visit** and enter a shop name and outcome. Optionally choose a gallery photo or take one with the camera; grant or deny the requested permission to check both paths.
3. Cancel the picker once and confirm the form remains intact. Save the visit. It should appear with `Pending` status and, if selected, a thumbnail.
4. Force-close and reopen the app while still offline. The visit and thumbnail should remain available.
5. Restore connectivity. The app should attempt sync; with the included mock sender, the status should become `Synced` after its short acknowledgement delay. You can also tap **Sync now**.

The mock sender always acknowledges successfully, so user-visible failed sync is exercised in unit tests with an injected failing sender rather than through a server outage in the UI.

## Offline-first and sync design

SQLite is the source of truth. `visitRepository.create` generates an ID and inserts the complete visit with `pending` status; the form waits for that write before navigating away. The UI reads visits from SQLite and never waits for a server response to consider a visit saved.

`syncService` is separate from the UI. It accepts a repository and a sender, loads both pending and failed records, and updates a row only after the sender acknowledges it. Exceptions mark the record failed without deleting its contents. An in-memory ID set prevents concurrent attempts for the same visit in the current process, and the visit ID is available to a future backend as its idempotency key. The current mock sender acknowledges all visits after a short delay; replace it with an authenticated API sender for production.

Connectivity changes and app startup initiate sync when online. The home screen also offers a manual retry. New visits are inserted first, then sync is launched in the background when connectivity is available.

## Database versioning

The database schema version is centralized in `src/database/migrations.ts` and tracked with SQLite's `PRAGMA user_version`. Initialization reads the stored version and applies each missing migration in order, each inside an exclusive transaction that updates `user_version` only after the migration succeeds. Version 1 safely adopts the existing visits table using `CREATE ... IF NOT EXISTS`; version 2 adds nullable `photo_uri` with `ALTER TABLE`, leaving existing visit rows and sync statuses intact. Add future schema changes as the next numbered migration; existing migrations should remain unchanged.

Photo files are copied to the app's persistent document directory under `visit-photos` before the visit row is inserted. SQLite stores the resulting local URI. A failed copy or insert prevents navigation and reports a save error; picker cancellation leaves the form unchanged. The mock sync service does not upload local photo files; a production backend would need a separate upload step and a server reference in the visit record.

## Assumptions and limitations

- The mock API returns success; failure and retry paths are covered using injected senders in tests. There is no server-side persistence or cross-device reconciliation.
- The automated repository test mocks SQLite calls, so it verifies the insert/query contract but does not itself prove database survival across a process restart. Use the manual offline check on a device for that verification.
- Photo file persistence and picker permission/cancellation flows have not been exercised on a physical device; the manual check above covers the intended gallery/camera and restart flow.
- The current automated suite does not render the screens, so form validation, navigation, safe-area layout, and NetInfo event handling still need UI or device integration tests.
- A process restart can safely retry records because all unsynced data remains in SQLite. In-flight locks are process-local; the backend should enforce ID-based idempotency.
- Automatic synchronization runs while the app is active. Background execution when the operating system suspends or terminates the app is not configured.
- Today's list uses the device's local calendar day.
- Screen recording: 'https://github.com/user-attachments/assets/47df7cad-3315-403b-bf5b-fec5aa15518b'.

## Next production improvement

Connect an authenticated backend with durable idempotency, exponential retry/backoff, and server-side observability, then add integration testing on physical devices in airplane mode and after process restarts.
