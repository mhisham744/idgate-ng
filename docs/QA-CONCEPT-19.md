# Requirement 19 verification

Scope: classic app v1.12.0, including desktop and phone layouts. Studio is separate.

## Design and persistence

- Delegation-profile Display/Edit/Delete is available during organization setup, with validation, confirmed deletion and recovery after device-storage failures.
- Existing-area reuse is checked in the UI and store for the signed-in personal administrator identity; ordinary membership does not grant reuse.
- Each VirtualLink has optional structure and vCodes data. Two hosts of one entity can have distinct assignments. Legacy role-level structure remains intact as a fallback for links that have never been assigned nodes.
- Directory, group/node expansion and Marketing node selection use the new assignments. Relation classes restrict Directory People and recipient eligibility to the matching administrator class.
- Note Store CRUD is scoped to signed-in person plus active account. Shared snapshots contain metadata only; durable files use a separate additive table, bounded by the existing attachment budget.
- New expiry notices use English generated text. Historical notices and the actual expiry transition remain unchanged.
- Every requirement 19 behavior can be disabled with the documented client/server flags while keeping its saved data.

## Isolation

Browser fixtures intercept every API request. Local server tests use PGlite or injected in-memory stores. No fixture messages, notes, links or posts are written into the shared business workspace.

A temporary Neon branch concept19-qa (br-lively-sun-aqfxu6jn) was cloned from main for real file-storage verification. Upload/read bytes, duplicate-request idempotency and rejection of another owner's read passed. Shared-workspace revision 660 and payload size were unchanged. Schema diff contained only idgate_note_files and its constraints. The branch was deleted after verification; project context and environment files were preserved. Existing plugin-managed Neon skills and MCP installation were reused without duplicate installation.

The app retains its shared demo identity model. Owner-scoped views and file queries do not introduce a new authenticated multi-tenant backend. Physical phone checks remain Hossam's acceptance step.

## Repeat

    npm run typecheck
    node --test tests/shared-state-server.mjs tests/presence-server.mjs tests/account-expiry.mjs tests/campaign-media-server.mjs tests/concept17-internal-codes.mjs tests/concept16-sync-merge.mjs tests/concept18-follow-history.mjs tests/concept18-sync-merge.mjs tests/concept19-link-account-data.mjs tests/concept19-organization-areas.mjs tests/concept19-note-store.mjs tests/concept19-note-files.mjs tests/concept19-sync-merge.mjs
    npx playwright test
    npm run build
    # Serve dist on 5188, then:
    node tests/concept19-production.mjs
    # Serve the feature-off build on 5190, then:
    TEST_BASE_URL=http://127.0.0.1:5190 TEST_ROLLBACK=true node tests/concept19-production.mjs

Compiled checks run in Chromium/WebKit at 1440px and 320px, covering Note Store edit/upload/download/delete, persistence, master-data codes, restricted directories, link fields, wizard controls and rollback data retention. Screenshots and results are under /tmp/idgate-concept19-compiled*.

## Focused verification

- 83 isolated server/helper/merge tests passed, including real PostgreSQL-compatible CAS, expiry, file limits, ownership, retries and concurrent data preservation.
- 18 organization, 18 link-account and 12 Note Store browser checks passed across Chromium and WebKit. Directory/expiry checks also run in the full regression suite.
- Eight compiled requirement-19 journeys passed: enabled and feature-off builds, each at desktop/320px in both engines. Four compiled baseline sign-in/navigation/mobile/Excel-export journeys passed.
- App and server TypeScript checks, normal/feature-off builds and whitespace checks passed. The pre-existing bundle-size advisory remains.
- Independent review found and resolved saved-class editing during rollback, upload/draft navigation races and a storage-limit retry edge case. A presence regression fixture was corrected to stop renewing a fixed lease when its fake clock advanced; product presence behavior was unchanged.
- Existing class-list and Quick Access tests were updated for the eight new classes and Note Store shortcut. Their focused reruns passed in both engines, including empty shortcut defaults and English/Arabic phone layouts.

## Full regression coverage

The 376-case full run completed with 370 passing on the initial pass. Its six failures were the old seven-class assertion (both engines), three old 17-shortcut assertions and the clock fixture described above. Corrected targeted reruns passed: two class cases, six catalog/mobile cases and four repeated presence cases. Fourteen subsequently added cases also passed separately (12 Note Store cases and two organization-save recovery cases). Final verified browser coverage is **390 cases** across Chromium and WebKit, with no unresolved failure.

Full run: /tmp/idgate-concept19-regression.log. Focused artifacts: /tmp/idgate-concept19-class-regression, /tmp/idgate-concept19-presence-regression, /tmp/idgate-concept19-note-store-chromium and /tmp/idgate-concept19-note-store-webkit. Additional handoffs record exact commands and the Quick Access reruns.

## Published release

- App commit: f104372. Version 1.12.0, build 1798231491948.
- Exact tested deployment: https://idgate-pu1tnzeut-mhisham744s-projects.vercel.app.
- Deployment ID: dpl_CQ8XuQoeySRoYCw7QiWWmYrw8iXA; production, READY; Vite build 40 seconds.
- Public classic link: https://idgate-ng.vercel.app/.
- Twelve hosted journeys passed on this deployment: requirement 19, requirement 18 and baseline routes/export, each in both engines at desktop/320px. Fixture API calls were intercepted.
- Real Note Store API checks confirmed unidentified requests are rejected and an authorized HEAD for a missing file returns 404 after additive schema initialization. No live file uploads or fixture records were created.
- The public link serves the same build ID. Matching-revision state polling returns bodyless 304; obsolete protocol returns 428. Public and file endpoints behave as expected.
- The bounded deployment runtime-error scan returned zero records, no excluded interval and no remaining page. This is release-time verification, not continuous monitoring.

The initial and pre-promotion shared snapshots are identical at revision 660. The post-promotion snapshot is revision 661, 463803 bytes, SHA256 55ef4f3b6c7e516ccee7a22067e111771ced4b8317374682a30c4851c5cd8eb8. Structural comparison found exactly one added read receipt on an existing message; every other field is unchanged. No message/note/post/link/entity record was added or replaced by release QA. The newer read receipt was preserved.

Hosted artifacts: /tmp/idgate-concept19-hosted/results.json, /tmp/idgate-concept19-hosted-18/results.json and /tmp/idgate-concept19-hosted-baseline/results.json. Live checks: /tmp/idgate-concept19-live-check.json. Both private promotion checkpoints are retained under /Users/I334056/.codex/backups/idgate-ng/.
