# Mobile workspace refresh

Version 1.14.0 makes Home, Messages and Statements fit the phone workflow. Studio is unchanged. The separate identity pilot and public research page remain available.

## Behavior

- A shared mobile mailbox toolbar replaces the persistent folder grids in Messages and Statements. Choosing a mailbox opens its destinations in a sheet with current selection/counts. Desktop navigation is retained.
- Message labels live inside the mailbox sheet. Label creation, renaming, deletion and moving conversations remain available. Subject search stays visible; unread and advanced criteria open through the filter control. Applied criteria are visible and can be cleared.
- Pending/Duties/Calendar/Status is visible only on Home within the mobile shell. Desktop retains it across pages. Counts still aggregate the user's accounts according to the existing activity rules. Changing page dismisses a previously open activity sheet.
- Home's Follow people action shares the network heading. Quick Access uses the same per-person saved identifiers, order and permission rules as the navigation drawer. An empty choice renders no section. Larger saved selections use a compact preview and an All shortcuts sheet. Unavailable selections stay saved and visibly disabled.

No preference fallback or new default shortcuts were introduced. No data model, authorization policy, provider configuration or database schema changed.

## Verification

Browser checks use isolated storage and intercept all API requests. They cover Home selections and person changes, mobile activity placement, mailbox switching, label operations, search/filters, compose entry, statement workflows, narrow English/Arabic layouts and desktop behavior. Existing presence, follow history, Quick Access and vacancy/BCC regressions are included. Compiled/hosted checks exercise the six primary destinations and real statement Excel exports without writing to the live workspace.

### Local release evidence

| Check | Result | Evidence |
| --- | --- | --- |
| Final mobile navigation suite | 18 passed, Chromium and WebKit | `/tmp/idgate-mobile-final-qa.log`, `/tmp/idgate-mobile-final-qa/` |
| Presence, Quick Access, follow history, vacancy authoring/BCC regressions | 72 passed, Chromium and WebKit | `/tmp/idgate-mobile-existing-regression.log` |
| Statement lifecycle and recipient privacy | 18 passed, Chromium and WebKit | `/tmp/idgate-mobile-statement-lifecycle.log` |
| Statement presentation, threads and real Excel exports | Passed in both engines | `/tmp/idgate-mobile-statement-export.log`, `/tmp/idgate-mobile-statement-export/` |
| Compiled app: six destinations and Excel exports at 1440px and 320px | All four engine/viewport combinations passed | `/tmp/idgate-mobile-compiled-smoke/results.json` |
| TypeScript and production build | Passed | `/tmp/idgate-mobile-final-typecheck.log`, `/tmp/idgate-mobile-final-build.log` |

The mobile suite verifies all six Message boxes and all nine Statement boxes, label creation/rename/deletion, filters and clearing, composing/Tools routing, saved/empty/unavailable shortcuts, Home-only activity, and 320px English/Arabic dark layouts. At the tested 390px width the first Message begins around 188px from the top; the first Statement begins around 178px. Desktop navigation is also checked. No horizontal page overflow or browser runtime errors were found in these scenarios.

During test development, two dismiss selectors needed correction (the shared sheet's accessible Close label and the Statement thread's separate Close action). An initial standalone export run lost its temporary Playwright-owned server; its successful rerun used a persistent server at port 5197. The final mobile suite is a clean 18/18 run. The build retains its existing large-chunk advisory.

These are automated browser checks, not physical-device certification. Screenshots and runner artifacts remain outside the repository. No test records were sent to the live workspace.

The research page and its downloadable Markdown also include the requested [UAE PASS YouTube channel](https://www.youtube.com/@UAE_PASS) under Further viewing.

### Published release

- Public app: https://idgate-ng.vercel.app/
- Public research: https://idgate-ng.vercel.app/identity-report/
- Immutable deployment: https://idgate-hy3tzsise-mhisham744s-projects.vercel.app
- Deployment ID: `dpl_4bkbnTHoaxfUU6xKgQik1kfAPRYM`
- Source: `911ff5d`, release tag `v1.14.0`, branch `feature/mobile-workspace-refresh`
- Build ID: `1798317471258`

The staged hosted build passed all four Chromium/WebKit and 1440px/320px combinations, each checking six primary routes and downloading/reading an Excel workbook. Evidence: `/tmp/idgate-mobile-hosted-smoke/results.json`. API calls were intercepted. It was then promoted without rebuilding. The public domain returned the same version/build ID; both the research webpage and Markdown download returned HTTP 200 with the requested channel link. Evidence: `/tmp/idgate-mobile-public-verification.json`.

## Revert

The source checkpoint is pre-mobile-workspace-v1.13.1. Create a branch from that tag to work on the previous version without resetting newer edits.

The exact prior production deployment is:

https://idgate-9z8znon03-mhisham744s-projects.vercel.app

To restore it from the linked idgate-ng project:

    npx vercel promote https://idgate-9z8znon03-mhisham744s-projects.vercel.app --yes

No data rollback is needed. Saved Quick Access choices, messages, labels and statements retain their existing formats and remain usable by the previous release. Never replace newer workspace data with an older snapshot to undo this visual change.
