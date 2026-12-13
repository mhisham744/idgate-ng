# Classic IDGate — Authorization and delegation testing

Release: **v1.7.0** · December 12, 2026 · Concept Notes **13/17–15/17**. Studio remains separate.

**Published at https://idgate-ng.vercel.app/. Start shared-data testing after restoration of the reviewed workspace.** The new database responds successfully but remains empty; inaccessible Upstash records have not been recovered automatically.

## Preserve and restore the existing workspace

The replacement storage uses the **Neon Free plan**, without upgrading Upstash. The old database remains available for recovery if the provider permits access; moving storage does not recover its records automatically.

Use the same browser and device that holds the latest test data. Keep its browser storage. If **Restore the shared workspace** appears, choose **Download local backup** first, then **Restore from this device**. Review the records and counts before choosing **Restore this copy for everyone**. An existing IDGate JSON backup can instead be imported and reviewed. A fresh demo copy is not a recovery source. See [the recovery instructions](SHARED-DATA-RECOVERY.md).

Before accepting the restored workspace, confirm known organizations, accounts, messages and delegations on a second device. If the latest records are absent, stop shared-data testing and preserve the backup for review.

## Hossam’s walkthrough

1. After the prerequisite is confirmed, open https://idgate-ng.vercel.app/ on desktop Chrome/Safari, **iPhone Safari** and **Android Chrome**. Refresh and check **v1.7.0** in Settings. No installation is required. Optional shortcuts: iPhone **Share → Add to Home Screen**; Android **Chrome menu → Add to Home screen**.
2. Sign in to the restored Hossam account. Use the identity switcher, inside the navigation menu on phones, to select personal and authorized organization roles. Prepare two intended Directory test recipients and a spare virtual role with an assigned delegation. Use recognizable test names and future validity dates.
3. As the personal account, start an organization draft and reach **step 3/8, Authorization Profile**. Create a profile, review the five sections below, search for an action and select matching actions. Save, reopen and reload. In an existing organization, compare a role allowed to create profiles with one allowed only to display them.
4. As the delegated virtual role, open **Settings → Delegation Share**. Focus **Find recipient** without typing, then search by part of a test recipient’s name or address. Select the recipient and an authority, set valid dates and Send. Open **Log → Sent** by double-click on desktop and tap on phones; inspect all nine fields below. Switch to the recipient and check **Received** and the private no-reply message.
5. Using an authorized managing role, change the shared authority’s amount, then authorization count. Check that each previous recipient receives the corresponding update. On the spare test role, remove the granted delegation or unlink the account; check the invalidity notice and log history. Sharing must not add entries to either Digital Tawkeel grant list.
6. Open **Settings → Digital Tawkeel → Grant Tawkeel**. Select a delegation, enter optional Remarks and grant it to a Directory test account. Check the sender’s **Granted by me**, the recipient’s **Granted to me**, and the automatic message. From the recipient’s card, use **Delegation Share** to show the Tawkeel to another Directory contact; compare the message with the original five fields below.
7. Repeat the main forms, pickers, logs and details in **English and Arabic**, **light and dark**, with the phone keyboard open. All content and actions must remain reachable without sideways scrolling. Spot-check messages, notifications, vacancy creation/hiring and an Excel download from earlier releases.

## 13/17 — Authorization Profile acceptance

The same hierarchy appears in organization creation step 3/8 and subsequent profile editing. Administration is the fifth section; the source request repeated the number “4”.

| Section or group | Required actions, in order |
| --- | --- |
| Home | Send New Post; Reaction; Comment; Forward; Save; Follow |
| Messages | Send New Message; Reply; Reply to All; Forward; Delete; Save; Move; Schedule send |
| Tools → Notification | Task Note; Calendar Note; Offer Note; Event Note; Training / Course Note; Tender / Purchase order Note; Other Note |
| Tools → Valuation | Subject; Event; Project; Decision; Performance; Improvement; Others |
| Tools → Voting | Statements; Reports; Items; Clauses; Articles; Others |
| Tools → Election | Persons; Groups; Committees; List; Other |
| Tools, remaining actions | IDGate Pass; IDGate Note; Complaint Note; Meeting request; Conference call; Create vacancy; Find Vacancy; Talent Acquisition; Advertising; Publish Note; Location; Camera; Video; Calculator; Converter |
| Settings | Create Communication Areas; Register an organization and its children below; Create Link Request; Accept Link Request; Create Contact Request; Create Group and its children below; Delegation Share; Information, News & Report; Unified inbox Function |
| Settings → Register an organization | Display an organization; Create/Display/Edit Communication Structure; Create/Display/Edit Authorization Profile; Create/Display/Edit Position; Create/Display/Edit Virtual Entity; Block / Unblock Virtual Entity; Unlink Virtual Account; Block / Unblock Virtual Account; Edit Delegation in Virtual Account; Delete Delegation in Virtual Account; Create delegation; Edit Delegation |
| Settings → Create Group | Display Group; Edit Group; Delete Group |
| Administration | Credential Wallet; Verify with IDGate; Issue Credential; Request to Pay |

“Delegation Show” uses the current **Delegation Share** name; “Camira” is corrected to **Camera**. **Digital Tawkeel** remains configurable under Settings to preserve existing functionality. Tools already hidden from the Tools page remain hidden there, while their requested authorization rows are retained.

Acceptance checks:

- Search, section collapse and bulk selection work. A search matching only child actions does not enable an unmatched parent or sibling.
- Saved profiles survive reopening and reload. Existing granular and legacy permissions are preserved; explicit action denials remain denied. Enabled counts exclude disabled actions.
- New Move/Schedule, assessment subtype and organization create/display/edit permissions affect the corresponding controls and actions. Display-only profiles cannot be edited; create-only and edit-only delegation catalog roles get the correct controls.
- Organization changes are scoped to the acting role’s organization. The personal account can still prepare its own draft organization; recruitment can still create a hired role.

## 14/17 — Delegation Share acceptance

| Check | Expected result |
| --- | --- |
| Find recipient | An empty query shows no complete Directory list. Only matching Directory accounts appear after typing. |
| Log details | A row opens by desktop double-click or phone tap. It shows **Recipient name, Recipient address, Subject, Maximum amount, Number of authorizations, Validity, Organization, User name, Account address**. |
| Separate function | Share records appear in the dedicated Sent/Received log. They do not appear in **Granted by me** or **Granted to me** and do not create a new Tawkeel or wallet credential. |
| Changed authority | Changes to the maximum amount or number of authorizations notify the previous share recipients, with the revised details and log history. |
| Removed authority | Deleting the granted delegation or unlinking the account notifies those recipients that the authority is no longer valid. |
| Messages | Each recipient receives a private automatic **no-reply** message. Repeating an unchanged refresh produces no duplicate notice. |
| Validity and access | Only authority held by the acting host can be shared. A share cannot extend beyond its original validity. Denied edits/deletes and changes to another organization are rejected. |

Recognized historical informational shares move to the separate log without deleting original signed records or historical credentials. Unrelated historical Tawkeel grants stay in their grant lists.

## 15/17 — Digital Tawkeel acceptance

| Location | Expected result |
| --- | --- |
| Grant Tawkeel | The delegation selector displays the **subject only**, without “Max. amount”. **Remarks** is an optional text field. Granting without Remarks still works. |
| Automatic grant message | Includes **Number of authorizations** and **Remarks**, alongside the original delegation details. |
| Granted by me | Contains only actual Tawkeel grants from Grant Tawkeel; excludes Delegation Share informational records. |
| Granted to me | Each received grant shows **Validity, Number of authorizations and Remarks**. |
| Share a received Tawkeel | The grantee can select another Directory account. The automatic message preserves the original **Subject, Maximum amount, Validity, Number of authorizations and Remarks**. |
| Existing grants | Old grants remain readable and retain their existing signed payload compatibility. New Remarks and authorization counts are included in new signed payloads. |

## Automated evidence and remaining acceptance

Final release verification, application commit `3ee3ec2`:

- **150 browser cases verified** across Chromium and WebKit, including all 34 synchronization/recovery cases. The final full run plus focused reruns cover every case. Interrupted navigation timeouts and an ambiguous test locator were investigated; the locator was corrected and affected cases passed on rerun.
- **10 isolated PostgreSQL/API tests**, **30 previous-release UI checks**, and both browser Excel export checks passed. Application/server TypeScript, production build and whitespace checks passed.
- Compiled recruitment journeys passed in both engines at desktop and 320px widths. The hosted release passed four compiled smoke journeys covering sign-in, navigation, phone overflow and real Excel downloads. The hosted harness now foregrounds its page and allows 15 seconds for sign-in/redirect completion.
- Hosted API checks: new-protocol GET **200**, unchanged revision **304** with no body, legacy GET **428** before database access. The replacement database is revision **0**, without restored records. No live test fixtures were written.
- Promoted deployment: `dpl_HL6qS58WTzdXLLQuWpebDrqbPpk8`. Its five-minute runtime error scan returned no error records. Logs are limited by the existing Vercel Hobby retention window.

Local evidence: `/tmp/idgate-final-qa.log`, `/tmp/idgate-sync-protocol-final.log`, `/tmp/idgate-poll-rerun.log`, `/tmp/idgate-talent-rerun.log`, `/tmp/idgate-server-final.log`, `/tmp/idgate-ui-final.log`, `/tmp/idgate-statements-final.log`, `/tmp/idgate-staged-smoke-final.log` and `/tmp/idgate-production-read-result.json`.

The following feature-level results supplement the integrated verification above. Counts describe distinct cases per listed suite, not repeated runs.

| Suite | Recorded result | Coverage |
| --- | --- | --- |
| [Authorization profiles](../e2e/authorization-profile.spec.ts) | **14 passed**, 7 each in Chromium/WebKit | Hierarchy, save/reload, search selection, legacy permissions, scoped actions, read-only settings, create/edit catalog controls, 320px English/Arabic dark layout |
| [Delegation and Tawkeel](../e2e/delegations-14-15.spec.ts) | **20 passed**, 10 each in Chromium/WebKit | Recipient search, complete separate logs, lifecycle notices, grant/share/revoke flow, migration and hashes, inherited grants, permission regressions, 320px touch/Arabic/dark forms and cards |
| [Notification lifecycle](../e2e/notification-lifecycle.spec.ts) | **18 passed**, 9 each in Chromium/WebKit | Ordinary notes, assessment deadlines, private responses and unread behavior |
| [Vacancy authoring](../e2e/vacancy-authoring.spec.ts) | **10 passed**, 5 each in Chromium/WebKit | Save/edit/post, recipient alerts, filters, access checks, mobile details and hiring access |
| [Shared-state server](../tests/shared-state-server.mjs) | **10 passed** | Revision-only reads, compression, concurrent writes, reset protection, outage handling and WhatsApp persistence without external sends |
| Static checks | Passed in feature handoffs | Application/server TypeScript and diff whitespace checks |

Evidence logs: `/tmp/idgate-authorization-13-final.log`, `/tmp/idgate-authorization-13-readonly.log`, `/tmp/idgate-authorization-13-catalog.log` and `/tmp/idgate-delegations-reviewed-v2.log`. The authorization base checks were also rerun after final compatibility changes; a locator-only required-field mismatch was corrected and its targeted checks passed. These logs are local release evidence, not files needed by Hossam.

Repeat relevant checks from the project root:

    npm run typecheck
    npm run test:e2e -- authorization-profile.spec.ts delegations-14-15.spec.ts notification-lifecycle.spec.ts vacancy-authoring.spec.ts
    npm run test:sync-server

Browser suites use isolated contexts with intercepted state API requests; they do not write test fixtures to live shared data. Server checks use isolated PostgreSQL and simulated provider failures. Integrated sync/cache verification includes first-load and restore races, storage failures, unknown future collections, two-tab baseline mismatch, legacy-client rejection and outage backoff.

**Physical iPhone and Android devices have not yet been tested.** Browser engine and touch/viewport emulation are supporting evidence; actual devices, restored data and cross-device delivery remain manual acceptance items. Permissions and signatures remain the app’s existing **client demo model**, not a new backend security or identity-verification system.

Record any failure with device/browser, v1.7.0 confirmation, language/theme, active account or role, steps, expected versus actual result, and an optional screenshot. Record pass/fail separately for desktop, iPhone Safari and Android Chrome.
