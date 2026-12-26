# Home feed refresh

Version 1.15.0 refreshes Business News and replaces the empty network placeholder with an IDGate welcome post. The previous mobile mailbox and shortcut changes remain in place.

## Behavior

- Business News presents a compact preview of real headlines, with publisher attribution, article links, refresh, preferences and sharing. Additional headlines are available on demand.
- When the selected network feed has no posts, its normal post list contains an IDGate welcome post. Its actions open the existing people search and, where posting is permitted, focus the composer.
- The welcome appears before the news digest in the empty feed and disappears when a real post is visible. It does not create a shared post, invent activity, or modify follow history.
- Existing news preferences, account scope, permissions and post sharing remain in use. There is no database migration or change to stored records.

## Verification

Test browser sessions intercept APIs and do not write to the live workspace.

| Check | Result | Evidence |
| --- | --- | --- |
| Home/news interactions and permissions | 22 distinct cases verified in Chromium/WebKit | `e2e/home-feed.spec.ts`, `/tmp/idgate-home-feed-qa.log` |
| Existing Home shortcuts and follow-action placement | 4 cases passed | `/tmp/idgate-home-feed-qa.log` |
| Final permission and EN/AR light/dark layout checks | 10 passed (a subset of the above cases) | `/tmp/idgate-home-feed-final-qa.log`, `/tmp/idgate-home-feed-final-qa/` |
| Compiled Home at 390px: welcome, follow, composer, first post, unified news expansion | Passed in both browser engines, no runtime errors | `/tmp/idgate-home-feed-compiled/results.json` |
| TypeScript and production build | Passed | `/tmp/idgate-home-feed-typecheck.log`, `/tmp/idgate-home-feed-build.log` |

Coverage includes preference persistence, settings navigation, both news scopes, a two-headline preview with a five-item cap, structured link sharing, permission revocation, account-switch cleanup, loading/empty/unavailable responses, and an empty feed that creates no synthetic records. English/Arabic light/dark screens were checked at 320px and desktop, with no horizontal document or main-content overflow.

One early WebKit run overlapped the CSS import being added and was interrupted by development-server reload. The first complete run passed 24 of 26 cases; the two failures were caused by the test attempting to enable news after switching to an account without settings permission. Enabling news before that switch corrected the fixture. Both permission cases and the eight layout cases passed in the final run. No application defects were found. The build retains the existing large-chunk advisory. These checks use browser emulation, not physical devices.

## Published release

- Public app: https://idgate-ng.vercel.app/
- Immutable deployment: https://idgate-k8nlhqd3q-mhisham744s-projects.vercel.app
- Deployment ID: `dpl_GHAW69DLZP5J8tF9vLzzAnVjzfdb`
- Source: `5254507`, release tag `v1.15.0`, branch `feature/home-feed-editorial`
- Build ID: `1798318476081`

The hosted build passed the same isolated Home browser checks in Chromium and WebKit before promotion: welcome rendering, follow search, composing a first post, welcome replacement and expansion of the unified news digest. Evidence: `/tmp/idgate-home-feed-hosted/results.json`. A separate read-only call to the live news endpoint returned HTTP 200 with five headlines; the research page returned HTTP 200 and retained the UAE PASS channel link. Evidence: `/tmp/idgate-home-feed-hosted-verification.json`. The tested deployment was promoted without rebuilding and the public domain returned the same version and build ID (`/tmp/idgate-home-feed-public-verification.json`).

## Revert

The source checkpoint is `pre-home-feed-v1.14.0`. Create a branch from this tag to recover the previous source without overwriting later work.

The prior v1.14.0 production deployment is:

https://idgate-hy3tzsise-mhisham744s-projects.vercel.app

From the linked `mhisham744s-projects/idgate-ng` project, restore it with:

    npx vercel promote https://idgate-hy3tzsise-mhisham744s-projects.vercel.app --yes

No data rollback is needed. Keep the current posts, preferences and follow history.
