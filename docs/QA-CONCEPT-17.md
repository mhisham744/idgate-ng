# Requirement 17 verification

Release: v1.10.0, branch feature/concept-17. Classic app only; Studio remains separate. Rollback instructions: [CONCEPT-17-ROLLBACK.md](CONCEPT-17-ROLLBACK.md). Phone acceptance steps: [HOSSAM-REQUIREMENT-17.md](HOSSAM-REQUIREMENT-17.md).

## Coverage

- Automatic presence: 5/10-minute thresholds, activity, hidden/resumed/offline/logout lifecycle, two real tabs, stale close ordering, lease expiry, backoff, Directory/message/tool/post indicators and both phone layouts.
- All-account top bar: aggregation independent of inbox scope, private note deep links, account-labelled duties and unchanged inbox preferences.
- Identity: deterministic legacy and cryptographically generated new 12-character codes, collision retries, uniqueness and nonmutation, immutable store actions, read-only organization tab, secondary-host addresses, reload, English/Arabic at 320px.
- Announcement: active individual host, active organization, class and explicit profile permission; required fields; Directory/group/node validation at send time; deduplication; blocked/unhosted accounts; private no-reply envelopes; storage rollback/retry; reload and mobile layout.
- Expiry: inclusive date-only validity in Africa/Cairo including DST, timestamp validity, shared hosts, legacy grants, explicit empty grant overrides, retained expiry audit, no-reply unread notices, deterministic IDs, idempotence, share-recipient updates, real mounted 15-second sweep and reload.
- BCC vacancy delivery: separate recipient envelopes/threads; Reply and Reply all target only sender; another candidate cannot see a private reply. Publication/messages save together.
- Navigation: Settings ordering, renamed labels, removed Tools sections, old route redirects, preserved selected shortcut IDs and empty default.
- Regression: notifications, calendar, communication profiles, requirement 16, mandates/delegation sharing, quick access, vacancies, sync conflicts/recovery and old-client compatibility.

## Data and backend checks

All browser fixture requests to state, presence, media and external-service endpoints are intercepted. Local server tests use isolated PGlite databases. No live sample messages, posts, uploads or WhatsApp sends are part of QA.

A temporary Neon branch qa-concept-17 was created from the current production database. Real additive schema migration, ordered multi-device presence and concurrent expiry were verified there. The branch's cloned payload and revision were restored exactly after expiry testing; synthetic presence rows were removed. Schema diff showed only the planned presence table/index/function and expiry metadata. Main was not used for fixture tests. The temporary QA branch was deleted after verification.

Expiry metadata is tied to the workspace revision, so a write by an old deployment invalidates it and forces a recheck after upgrade. Normal unchanged reads use small metadata and return 304. Heartbeats never read/write the shared workspace. The 4 MiB state limit remains: automatic notice growth is checked before commit, so an oversized expiry cannot make the saved workspace unreadable. At capacity the update fails safely; no records are silently trimmed.

## Evidence

- All requirement-17 browser cases passed in Chromium and WebKit, including real touch/320px English/Arabic coverage.
- 96 Chromium regression cases passed across the two targeted groups after updating expected names/tab ordering and making test-only language imports resilient to Vite module refreshes.
- Compiled release and feature-off builds passed in both engines at 1440px and 320px. The feature-off checks retain codes, messages, virtual accounts, presence preferences and shortcut selections and make no automatic presence requests.
- Four compiled requirement-16 journeys passed against the updated build.
- 52 additional WebKit regression cases passed, including sync/recovery, notifications, mandates and quick access. One navigation-timeout case passed its targeted rerun.
- 48 isolated server/helper/merge checks passed, including exact transformed PUT acknowledgments and atomic capacity rejection. Four browser cases verify transformed saves/restorations with in-flight edits and slower device clocks.
- App/API/server TypeScript, production build and whitespace checks passed. The existing large-bundle advisory remains.

Local evidence is under /tmp/idgate-concept17-*. Browser traces use unique output directories. Physical iPhone/Android acceptance remains Hossam's check; browser emulation does not replace hardware testing. The existing client demo identity model is unchanged.

## Repeat

    npm run typecheck
    node --test tests/shared-state-server.mjs tests/campaign-media-server.mjs tests/presence-server.mjs tests/account-expiry.mjs tests/concept17-internal-codes.mjs tests/concept16-sync-merge.mjs
    npx playwright test e2e/concept17-*.spec.ts e2e/vacancy-authoring.spec.ts
    npm run build
    # Serve dist on 5188:
    node tests/concept17-production.mjs
    # Serve this separate feature-off build on 5189:
    VITE_CONCEPT_17_ENABLED=false npx vite build --outDir /tmp/idgate-concept17-off-dist
    TEST_BASE_URL=http://127.0.0.1:5189 TEST_ROLLBACK=true node tests/concept17-production.mjs
