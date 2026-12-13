# Shared workspace recovery

The original Upstash database rejected reads after its free bandwidth limit was reached. The app now supports a dedicated Neon database on the verified Free plan. The Upstash database is retained; its existing data and WhatsApp history have not been deleted.

## Restore existing test data

1. Use the same browser and device where you last tested IDGate. Do not clear browser storage or use a private window.
2. Open https://idgate-ng.vercel.app/ and refresh. Confirm v1.7.0 or later in Settings. Sign in if prompted.
3. If the app says **Restore the shared workspace**, first choose **Download local backup**.
4. Choose **Restore from this device**. Review the counts and confirm that the visible workspace is your latest test copy. Select **Restore this copy for everyone**.
5. Open the link on a second device. It should load the restored shared workspace. Only one device needs to perform recovery.

If the latest copy is on another device, use that device instead. A downloaded IDGate JSON backup can also be selected with **Import backup**, reviewed, and restored. If no device retains the latest data, use Upstash Console's Backup & Export if available or request data export from Upstash support; the app cannot reconstruct inaccessible server-only records. Do not restore a fresh demo copy over your testing data.

## What changed

- The previous client downloaded the entire dataset every four seconds. The new client checks a small revision every 30 seconds while the tab is visible and has been used within the last two minutes. Interaction or returning to the tab resumes checks.
- Unchanged revisions return HTTP 304 without the full snapshot. Stored snapshots are compressed. Errors use increasing retry delays.
- Refresh every open IDGate tab to load v1.7.0. Legacy polling requests are rejected before database access. The new sync API uses `protocol=2` for both initial and conditional reads.
- A local revision marker pairs each saved workspace with its sync baseline. If an older tab leaves a mismatched saved copy, synchronization pauses for backup and review rather than treating newer records as deleted.
- Atomic revision checks prevent an older device from overwriting a newer version. Independent record edits merge. When the same field changes on two devices, the app preserves the local copy and offers a backup before loading the shared version.
- New WhatsApp thread records use the same replacement database. Historical threads remain in the suspended Redis database until they can be exported; no real WhatsApp messages are sent by automated tests.

The Free plan still has usage limits. This change removes repeated full downloads and idle polling; it does not make usage unlimited. Device-held photo and attachment previews remain local, as before.

## Verification

    npm run test:sync-server
    npm run test:e2e -- sync.spec.ts sync-regressions.spec.ts

Server tests use isolated PostgreSQL (PGlite) and mocked Redis/provider failures. Browser tests intercept the state API and cannot write to live shared data. Tests cover conditional reads, compression, concurrent writes, revision validation, reset tombstones, outage backoff, reload recovery, in-flight edits, conflicts, and explicit recovery.
