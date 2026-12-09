# Classic IDGate review — 9 December 2026

The classic application now uses a consistent Tide design, professional gateway branding, a desktop sidebar, mobile navigation, and persistent Pending / Duties / Calendar / Status actions. The classic store, routes, permissions, and organization workflows remain in this project. Studio remains a separate application.

## Open the reviewed build

- Local walkthrough: http://localhost:5173/?review=1796855520496#/home
- Application version: 1.3.0. Reviewed build: `1796855520496`.
- The walkthrough server serves `dist-review`, not development source. This avoids displaying partially edited screens. Existing browser data and identity are preserved.
- On a fresh browser, select **Sign in**, choose **Hossam Kamal Fouad**, then **Authenticate**. Use the identity switcher to test personal and organization roles. On a phone-sized screen, the switcher is in the navigation menu and on Overview.

## Changes worth reviewing

- Tide light is the default for new browsers; saved light/dark choices are retained.
- Overview puts identity, quick access, and attention counts before the feed. Unread counts use prominent red badges.
- Message folders fit narrow screens. The mobile composer keeps attachment, draft, and send actions accessible.
- Directory, Organizations, Wallet, Tools, and Settings use consistent surfaces and responsive layouts. Organization tabs wrap.
- About uses the shared gateway wordmark. IDGate Code explains role eligibility and provides an identity switcher instead of showing an empty page.
- Shared dialogs trap keyboard focus, handle nested Escape dismissal, and respond to the mobile visual viewport. Clickable rows/cards support Enter and Space.
- Fixed conditional hooks in IDGate Code, stale Wallet list memoization, and an inactive Forward action. Forwarding requires permission, asks for confirmation, preserves attribution and content, and keeps restricted audiences restricted.

## Verification evidence

| Check | Result | Coverage |
| --- | --- | --- |
| TypeScript | Passed | `npm run typecheck` |
| Production build | Passed | `npm run build -- --outDir dist-review` |
| Route/reflow matrix | 1,104 passed, 0 failed | 23 routes × 3 widths (1440, 390, 320) × 2 languages × 2 appearances × 2 identities × Chromium/WebKit |
| Production browser journeys | 4 passed, 92 route visits | Actual sign-in, navigation, search, CEO switch, Calendar, keyboard focus, Escape, reload; desktop/mobile in Chromium/WebKit |
| Workspace journeys | 10 passed | Overview destinations; image posts, comments, reactions, saved posts, confirmed forwarding, permissions and persistence; 19 Tools entries; Settings, language/appearance persistence, reset cancellation |
| IDGate eligibility journeys | 4 passed | Chromium/WebKit at 320/390px, English/Arabic; personal, CEO, blocked and unlinked identities |
| Communications focused review | Passed | Mobile folders, draft save/reopen, composer controls at short viewport height, Statements layout |
| Brand exports | Passed | 34 PNG dimensions/opacity/safe areas, Android XML, reproducible generation |

The final route sweep explicitly asserted the rendered light/dark background and language direction. It scanned the vertically scrolled content for nested horizontal overflow and captured page errors. Desktop, mobile, and Arabic/dark screenshots were visually reviewed. The earlier appearance setup in the development harness was corrected before the final sweep; its results are superseded.

Local evidence (temporary files on the review machine):

- `/tmp/idgate-classic-review/results.json`
- `/tmp/idgate-classic-review-verified-appearance.log`
- `/tmp/idgate-classic-built-check.log`
- `/tmp/classic-workspace-functional-results.json`
- `/tmp/classic-idgate-empty-state-results.json`
- `/tmp/idgate-classic-release-build.log`

Tests used isolated browser contexts and did not clear the walkthrough browser's saved data. Playwright was used as an external verification tool; the classic application has no runtime dependency on Studio.

## Hossam's walkthrough

1. Start with Overview: check quick access and unread badges. Open all four persistent status actions.
2. In Messages, open a thread, check folders, compose, save a draft, reopen it, then send a test message.
3. In Statements, review incoming items and their available responses. Switch identity to compare role permissions.
4. In Tools, inspect each tool and the credential wallet. Check the IDGate Code in an active organization role.
5. In Organizations, switch to an authorized organization identity and inspect its management tabs. Review Directory and Groups.
6. In Settings, review personal data, language, appearance, and identity switching. Reload to confirm saved choices.
7. On iPhone Safari and Android Chrome, repeat the message composition and dialog steps with the on-screen keyboard open. Check portrait, landscape, and normal text-size settings.

## Boundaries

This is browser verification of the classic interactive demo, not certification of every business transaction or external service. The local Vite preview serves static assets. Shared cross-device state, live news, WhatsApp delivery, and signed Apple Wallet passes require their hosted API/configuration and were not verified as live services in this pass. `localhost` is local to the walkthrough computer and is not a remote testing link.

Chromium/WebKit viewport tests do not replace testing physical iPhones and Android devices. Native icon/splash resources were updated; native binaries were not rebuilt or installed in this pass. The existing Vite bundle-size warning remains (about 731 kB minified JavaScript); the build succeeds.

## Reproduce the reviewed preview

```sh
npm run typecheck
npm run build -- --outDir dist-review
npm run preview -- --host 127.0.0.1 --port 5173 --strictPort --outDir dist-review
```

Stop an existing server on 5173 before starting a replacement. Future development should use a separate port and build directory while a live walkthrough is in progress.
