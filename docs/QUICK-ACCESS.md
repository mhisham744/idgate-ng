# Quick Access — classic IDGate

Open [IDGate](https://idgate-ng.vercel.app/) and sign in. Quick Access appears directly below Workspace in the left sidebar. On a phone, open the navigation menu at the top left (top right in Arabic).

Quick Access starts empty until you choose your own shortcuts. Previously saved selections stay as you chose them.

## Customize your shortcuts

1. Select the sliders button beside **Quick access**.
2. Search by page name or browse the four groups. Select a card to add it; select it again or use its × button to remove it.
3. Use the up/down buttons under **Your shortcuts** to set the order.
4. Select **Save shortcuts**. Cancel, × or Escape discards the draft.

**Clear all** leaves the section empty, with an Add your shortcuts button. **Reset suggestions** restores Directory, Identity wallet and Find Vacancy; save to keep that change. There is no fixed shortcut limit within the 17 supported destinations.

On a supported page, the **pin button in the top bar** adds/removes that page immediately. A filled pin means it is already selected.

## Your account and workspaces

Your choices belong to the person who signed in. They remain available when you switch between your personal account and organization roles; other people have their own selections. Reloading the browser preserves both your choices and their order.

If another device changes your shortcuts while you are editing, choose **Load latest shortcuts** to use those changes, or **Keep my selection** followed by **Save shortcuts** to use your draft. An untouched editor updates automatically.

Some actions require an eligible organization role or permission. A saved shortcut stays in the list with a lock when it is unavailable in the current workspace; switching to an eligible role makes it usable again. Opening a shortcut does not grant permissions.

Preferences save on the current device and use the existing shared-workspace sync for other devices. If the app displays **Restore the shared workspace** or another sync warning, local choices still save, but cross-device updates wait until shared sync resumes. Follow [Shared data recovery](SHARED-DATA-RECOVERY.md) to restore the latest existing workspace.

## Available destinations

| Group | Shortcuts |
| --- | --- |
| Communication | Directory, Groups, Saved posts |
| Tools & opportunities | Find Vacancy, Create Vacancy, Talent Acquisition |
| Identity & credentials | Identity wallet, Verify credential, IDGate Code, Personal account, Digital Tawkeel, About IDGate |
| Workspace & organizations | Organizations, Register organization, Communication areas, Link request, Delegation Share |

The main Workspace links remain above this section. English/Arabic labels follow your selected language; the editor supports light/dark themes, keyboard navigation and touch controls.

## Quick test for Hossam

1. Start with the empty section. Add Digital Tawkeel and Saved posts, remove one, add it back and move a shortcut to the top. Save, reload and confirm the order.
2. Open Directory from Settings and use its top-bar pin twice. Confirm it appears and disappears in Quick Access as you toggle it.
3. Change the selection, then Cancel. Confirm your saved list is unchanged.
4. Switch to an organization identity. Confirm your selection remains, with unavailable actions locked as appropriate.
5. Sign in as another person and confirm they have their own list. Return to your account and confirm yours is restored.
6. On iPhone Safari and Android Chrome, repeat add/remove/save through the navigation menu. Check Arabic, dark mode and portrait orientation.

## v1.8.0 verification

Published December 13, 2026 at https://idgate-ng.vercel.app/. Application commit/tag: `db7382c` / `v1.8.0`. Deployment: `dpl_DZcoER3pLbiXud72ysKAw1Jfa85F`. The local review app on port 5173 was updated too.

Automated checks use fresh isolated browser contexts and intercept the shared-state API; they never upload test fixtures to the live workspace.

- 28 Quick Access cases across Chromium and WebKit cover saved order, add/remove/reset/empty lists, separate users, role availability, storage failures, synchronization conflicts, keyboard use and 320px touch layouts.
- 58 existing synchronization and recruitment-layout cases passed alongside this feature, including offline edits, recovery safeguards and English/Arabic light/dark layouts.
- The compiled app passed four complete UI journeys: Chromium and WebKit at 1440px and 320px, using actual sign-in, customization, reload, sign-out/account switching, page pins, and Arabic/dark navigation.
- The staged production build passed those four Quick Access journeys again, plus four general smoke journeys covering six main routes and real Excel downloads. That exact build was then promoted.
- The public URL returns v1.8.0. Read-only API checks returned 200 with an existing workspace at revision 1, 304 for an unchanged revision and 428 for an obsolete client protocol. The release runtime error scan returned no error records in its five-minute window.
- Application TypeScript, production build and whitespace checks passed. Browser emulation is verified; physical iPhone/Android acceptance remains part of Hossam’s walkthrough above.

Local evidence: `/tmp/idgate-1.8-final-tests.log`, `/tmp/idgate-1.8-quick-access-final.log`, `/tmp/idgate-1.8-hosted-quick-access/`, `/tmp/idgate-1.8-hosted-smoke/`, `/tmp/idgate-1.8-production-api.json` and `/tmp/idgate-1.8-runtime-errors.jsonl`.

Repeat the checks from the project root:

```sh
npm run typecheck
npm run test:e2e -- quick-access.spec.ts sync.spec.ts sync-regressions.spec.ts recruitment-layout.spec.ts
npm run build
# With the compiled app served on port 5188:
npm run test:quick-access-production
```
