# Requirement 16 — testing guide

Open https://idgate-ng.vercel.app/ and confirm **v1.9.0** in Settings. Use the same link on desktop, iPhone Safari and Android Chrome. Refresh once to load the release. There is no App Store installation step; Add to Home Screen is optional.

Use designated test accounts and label created items clearly. Delivery changes the shared workspace for the selected recipients. This guide does not require an external email, WhatsApp send or paid plan.

## Preparation

An organization administrator should activate Marketing Services in the new management tab after Delegations. It is inactive for existing organizations until selected. Choose an active virtual role with the relevant authorization-profile actions: IDGate Pass, IDGate Note and/or Advertising. Entity Class organizes accounts; it does not grant permissions. Classify at least one reachable virtual recipient as **Com. Admin.** and ensure it has an active host.

Advertising matches available profile data. Use test recipients with visible languages and matching demographic details; closed profile sections are not used to reveal matches. Nationalities use nationality labels, while country and Mother Tongue fields use actual country/language names.

## Acceptance checklist

| Area | Steps and expected result |
| --- | --- |
| Identity code | Switch to an authorized linked virtual role. Settings → Identity & access shows the QR after the address; Tools no longer shows that card. An existing IDGate Code shortcut still works. |
| Entity Class | In organization wizard step6 create/edit a virtual entity. Select each of the seven available classes; save/reload and display details. Existing unclassified entities display Regular without receiving extra permissions. |
| Marketing Services | In wizard step1 toggle Active/Inactive. In organization management verify the Marketing Services tab follows Delegations. Authorized edits persist; display-only viewers cannot toggle it. |
| Pass | Tools → IDGate Pass. Choose One Entry or Multiple Entry, From/To dates and one exact personal internal code or full virtual address. Send. The log shows status and the recipient receives one no-reply Message with details and a QR. Reload and check again as the recipient. |
| Pass validation | Past/invalid/reversed dates, partial/ambiguous addresses, blocked roles and missing permissions must not create a pass or message. Active-only filtering excludes scheduled and expired passes. Both boundary dates are included in the displayed issuer timezone. |
| IDGate Note | Choose Notification, Requirements or Complaint and enter Description. Preview shows reachable active Com. Admin. accounts. Send and open Sent notes. As a recipient, accept or clarify, exchange responses and close it through the usual task-note controls. |
| Advertising | With Marketing Services active and permission granted, choose Advertising/Publishing and a title. Complete gender, age, Nationality1/2/3, residence country and Mother Tongue. Optional To selects Directory accounts/groups/nodes. Check the matching count, send and verify only matches see the post on Home, with an automatic author copy in Post Store. |
| Audience details | Test Any versus specific selections, inclusive age range, individual nationality slots, multiple cities and education/career entries. Values within one field are alternatives; different fields must all match. One host must satisfy all criteria for a shared virtual recipient. |
| Media | Attach a valid picture or playable video/reel ≤10 seconds and ≤3 MiB. Send, reload and view on another device. A longer/invalid file is rejected; a failed upload must retain the form and must not send a partial post. Safari supports video byte ranges. |
| Access changes | Disable Marketing Services or remove role authorization and verify sending is unavailable. Personal, blocked and unlinked roles cannot issue new Passes/Notes/Advertising. |
| Tools and shortcuts | Publishing Note is hidden. Quick Access still starts empty for users without saved choices, and existing personalized selections remain intact. |
| Phone layout | Check 320px+ portrait widths, English/Arabic and light/dark. Forms, pickers, logs, messages and QR cards should fit without horizontal page scrolling. Check keyboard, date pickers, video playback and Add to Home Screen on real devices. |

One Entry/Multiple Entry is included in the issued QR. This requirement adds issuance and delivery; it does not add a physical gate scanner or one-use redemption service.

## Automated evidence

Local release verification:

- **240 distinct browser cases verified** across Chromium and WebKit. The combined run passed225 initially; failed sync cases exposed unnecessary normalization of legacy informational notes and were fixed. All36 synchronization/recovery cases passed the follow-up run. The four interrupted Chromium layout/setup cases passed the17-case layout follow-up. Two additional no-op sync cases passed in both engines.
- **62 requirement-16 cases** cover Pass issuance, recipient privacy, no-reply delivery, QR persistence, dates/status filters, organization classes/marketing, note recipients and lifecycle, advertising audience matching/media/errors, mobile English/Arabic, and old-client synchronization. These are included in the240 count above.
- **23 isolated server/merge checks passed**:10 shared-state/PostgreSQL tests,5 media tests,8 merge/backup tests.
- **Four compiled application journeys passed**, Chromium/WebKit at1440px and320px, covering all requirement-16 flows including recipient delivery and automatic Post Store saving.
- **Four compiled feature-off journeys passed** after a fresh rollback build. Legacy edits/reloads preserve optional fields, pass/QR data, system-message references, advertising/media data, note subtype and shortcut choices. An untyped legacy informational IDGate Note retains needsResponse:false through migration.
- Application and media API/server TypeScript, production build and whitespace checks passed. The existing bundle-size advisory remains; it is not a failed build.

Evidence is stored outside the repository in /tmp/idgate-concept16-full.log, /tmp/idgate-concept16-rerun.log, /tmp/idgate-concept16-ui-retry.log, /tmp/idgate-concept16-sync-extra.log, /tmp/idgate-concept16-production/results.json and /tmp/idgate-concept16-rollback-final/results.json.

Repeat checks from the project root:

    npm run typecheck
    npm run test:e2e
    node --test tests/shared-state-server.mjs tests/campaign-media-server.mjs tests/concept16-sync-merge.mjs
    npm run build
    # Serve dist on5188, then:
    node tests/concept16-production.mjs
    VITE_CONCEPT_16_ENABLED=false npx vite build --outDir /tmp/idgate-concept16-off-build
    node tests/concept16-rollback.mjs

Browser fixtures are isolated and shared-state requests are intercepted. Media checks use an in-memory PostgreSQL instance and mocked upload endpoints; no sample records or binary uploads are written to the live workspace. Hosted release verification, December14,2026:

- Application commit **7ac9864**, release tag **v1.9.0**, branch **feature/concept-16**.
- Promoted deployment **dpl_Echbko28gADv96J5JKED4SnjbkLj**: https://idgate-j4ajmrk37-mhisham744s-projects.vercel.app. Public classic link: https://idgate-ng.vercel.app/.
- **Eight hosted compiled journeys passed**: four requirement-16 journeys and four baseline sign-in/navigation/mobile/Excel-export journeys, in Chromium/WebKit at1440px and320px. The staged build was promoted unchanged. Received Pass QR appears before its duplicated message details for quick phone access.
- Public version is1.9.0, build1797290113662. Shared API GET returned200 with the existing workspace at revision77; unchanged polling returned304 with zero body; legacy protocol returned428; invalid media IDs returned400.
- The shared workspace hash remains e3914fd29af974f6a2f91d556f678f181b963cd3a00640e79c1cf5a62360620e, identical to the private baseline backup. Release testing did not change shared data or send real communications.
- The deployment's five-minute runtime-error query returned zero records. This is a limited observation window, not a guarantee against future failures.

Hosted evidence: /tmp/idgate-concept16-staged/results.json, /tmp/idgate-concept16-staged-baseline/results.json, /tmp/idgate-concept16-live-check.json and /tmp/idgate-concept16-runtime-errors.jsonl.

Physical iPhone and Android hardware acceptance remains Hossam's final check. Chromium/WebKit touch and viewport emulation is supporting evidence. The app retains its existing client demo identity model; this release does not introduce a new production authentication system.

Rollback procedure: [CONCEPT-16-ROLLBACK.md](CONCEPT-16-ROLLBACK.md).
