# Requirement 18 verification

Release v1.11.0 on feature/concept-18, classic app only. See [rollback](CONCEPT-18-ROLLBACK.md) and [Hossam's phone checks](HOSSAM-REQUIREMENT-18.md).

## Coverage

- Query-only Link/Contact requests: blank/whitespace, name, internal code and mobile matches; selected-person retention; duplicate/pending contact exclusions.
- Group/Vacancy Directory pickers: current Directory boundaries, multiple selection/removal, query reset, saved choices and historic group members; keyboard/touch access, 320px English/Arabic and footer clearance.
- Follow delivery: inclusive start/exclusive end, unfollow/refollow gaps, reload, removal by author, duplicate actions, active/unified identities and preserved independent contact/explicit-audience/communication-area access. Failed saves restore memory and offer a visible retry.
- Vacancy publication: exactly one deduplicated BCC envelope, candidate opt-in and criteria, blocked/inactive/outside Directory exclusions, no alerts for a draft, complete job details, atomic failure/retry and no duplicate publication. Reply and Reply all target only the sender; another BCC candidate cannot see private candidate replies or sender responses.
- Marketing: all seven Any defaults, exclusivity, specific-language privacy, missing/private language records, valid send, automatic Post Store saving and reset on send/account change. Existing media and authorization constraints remain covered.
- Talent: delegation details absent for self and other people, including publicly displayed and singular/multiple grants. Allowed employment details remain visible.
- Navigation/address: Home label and accessible navigation, each full virtual address directly after organization, signed-in secondary/historic host correctness and wrapping.
- Reversal: enabled and feature-off compiled builds, legacy selectors/defaults/feed visibility, retained history/messages/groups/posts/grants, old snapshot omission, backup preservation and concurrent first-history merging.

## Isolation and limits

Browser fixtures intercept every API request, including state, presence and media. Server tests use isolated PGlite databases. No live test messages/posts, media uploads or external sends are performed. Requirement 18 needs no new database resource, schema migration or paid plan.

The existing shared demo identity model remains in place. BCC privacy assertions cover the application's recipient views and reply routing; this release does not replace the shared-workspace backend with per-user server authorization. Physical iPhone/Android checks remain Hossam's acceptance step.

Initial browser failures caused by outdated test selectors and duplicate Vite HMR module imports were corrected in the test harness, then rerun. The vacancy mobile test now changes language through the real Settings controls. Follow tests capture the actual loaded store module outside the page because Playwright's clock replaces browser performance entries.

## Repeat

    npm run typecheck
    node --test tests/concept18-follow-history.mjs tests/concept18-sync-merge.mjs tests/concept16-sync-merge.mjs
    node --test tests/shared-state-server.mjs tests/presence-server.mjs tests/account-expiry.mjs tests/campaign-media-server.mjs tests/concept17-internal-codes.mjs
    npx playwright test e2e/concept18-*.spec.ts e2e/vacancy-authoring.spec.ts e2e/concept16-advertising.spec.ts e2e/talent-acquisition.spec.ts
    npm run build
    # Serve dist on 5188, then:
    node tests/concept18-production.mjs
    # Serve a separate feature-off build on 5190, then:
    TEST_ROLLBACK=true TEST_BASE_URL=http://127.0.0.1:5190 node tests/concept18-production.mjs

## Local results

- 74 focused browser checks passed across Chromium/WebKit: 14 selector, 12 follow-history/retry, 16 vacancy, and 32 Marketing/Talent cases.
- 40 Chromium regressions passed for Quick Access, recruitment layouts/search, shared/historic addresses and authoritative sync acknowledgments.
- 58 isolated server/helper/merge checks passed, including older-client omission, concurrent history, BCC backup preservation and failed persistence.
- Four compiled baseline journeys passed across both engines at 1440px/320px, including sign-in, main routes, mobile overflow and Excel export.
- Eight requirement-18 compiled journeys passed: enabled and feature-off builds in both engines at 1440px/320px. They author/publish vacancies, send private Reply/Reply all, verify rollback envelope counts, check feed history and retain existing saved data.
- App TypeScript, production and feature-off builds, independent review and whitespace checks passed. The existing bundle-size advisory remains.

Local artifacts and logs are under /tmp/idgate-concept18-*. Source, backup and deployment identifiers are recorded with the release after verification.

## Release identifiers

- Application commit: 66718a4 (feature/concept-18).
- Immutable deployment: https://idgate-5o0q7husq-mhisham744s-projects.vercel.app.
- Deployment ID: dpl_7QtnUfRSNqGM4VhTEXqjdMJG45R5.
- Public classic URL: https://idgate-ng.vercel.app/.
- Previous immutable deployment and private backup: [rollback guide](CONCEPT-18-ROLLBACK.md).

## Published verification

- Public version 1.11.0, build 1797959332017. Release tag v1.11.0 points to application commit 66718a4; pre-concept-18-v1.10.0 preserves the starting point.
- Twelve hosted journeys passed on the exact promoted deployment: requirement 18, requirement 17 and baseline sign-in/navigation/mobile/Excel export, each in Chromium/WebKit at 1440px/320px. Every fixture API request was intercepted.
- Public app GET 200 serves the expected build. Shared-state GET 200 remains revision 561; a matching-revision GET returns 304 with zero body; old protocol returns 428.
- Initial, pre-promotion and post-promotion snapshots are identical: 437261 bytes, SHA256 94400da3bc8ac76f880224a77344271b89b83f3671672a384fe5ade866b078ae. No live test records or data replacements occurred.
- The bounded deployment runtime-error scan returned zero error records with no omitted interval or remaining page. This is a release-time check, not continuous monitoring.

Hosted results: /tmp/idgate-concept18-hosted/results.json, /tmp/idgate-concept18-hosted-baseline/results.json and /tmp/idgate-concept18-hosted-17/results.json. Live endpoint checks: /tmp/idgate-concept18-live-check.json.
