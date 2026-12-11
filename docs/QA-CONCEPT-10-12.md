# Classic app — Recruitment review

Scope: Concept Notes 10/17–12/17 and associated formatting changes. Review date: December 11, 2026. Release: v1.6.0. Studio remains a separate application.

## Behavior to verify

- Tools → Create Vacancy is creation only. Statements → Vacancy Log lists saved/posted vacancies and allows authorized draft edits and publication. Tools → Find Vacancy is search only.
- Message address is filled from the creator's virtual identity and retained when the draft is edited. Nationality accepts several choices; creation Residence country accepts one. Language choices are Arabic, English, French, German and Hindi; countries use country names.
- Save sends no messages. Save & post / Post sends separate private messages containing all Job Details to matching candidates and selected Directory accounts that enable vacancy notifications. Overlapping recipients are deduplicated and repeated publication is blocked.
- Find Vacancy applies filters on Run, excludes drafts/closed/expired/inaccessible vacancies and opens complete details on click, tap, double-click or Enter. Unspecified preferred criteria are unrestricted. One age means exact age; two mean an overlapping range. A selected fluency must meet the vacancy's minimum.
- Talent Acquisition uses alternatives within a multiple-value field and combines separate fields. Codes/emails match complete values; phone numbers ignore formatting; education/career text supports partial matches. Run applies changes; Clear resets. Languages match the master-data language slots and minimum fluency.
- Talent results and read-only profiles obey personal, contact, language, education and career privacy. Training/certifications follow Education privacy, matching Personal Master Data. Role history and delegation details honor their display settings. Switching identity clears the selected profile and recalculates access.
- Tools is immediately above Settings. Complaint Note, Meeting Request, Conference Call, Location, Camera, Videos, Calculator and Converter are hidden from Tools. Delegation Share replaces Delegation Show.

## Automated verification

Tests use isolated browser contexts and block shared-state API calls. Test vacancies, applications and alerts never reach live shared data.

| Area | Coverage |
| --- | --- |
| Authoring and alerts | Required fields; creator/address preservation; organization/host guards; all preference matching; opt-in and inactive-recipient exclusion; separate complete alert threads; Directory deduplication; publish once; Save silence |
| Vacancy lifecycle | Create → save → edit → reload → display → post; eligible applications and duplicate prevention; shortlist → hire → linked role and employment credential → close |
| Find Vacancy | Every filter, exact/range ages, multi-value alternatives, fluency, visibility and expiry; explicit Run; tap/click/delayed double-click/keyboard details; idempotent Apply |
| Talent | Multiple-entry/filter bindings; section privacy in matching and opened profiles; role/employer pairing; history/delegation display; identity changes; unfinished entry committed by a direct Run tap |
| Layout | Chromium and WebKit; 1440px, 390px, 320px; English/Arabic and light/dark; expanded selectors and long content; no horizontal overflow in checked screens |
| Prior functionality | Notification lifecycle and Toronto/Cairo date handling; compiled main navigation and real Excel download |
| Compiled release | Real sign-in and identity switch; create/save/log/post/reload/find/details/apply; talent search and read-only account details at desktop and 320px |

Repeat source checks:

    npm run typecheck
    npm run test:e2e

For compiled checks, use a separate review folder and preview server:

    npm run build -- --outDir dist-review
    npm run preview -- --outDir dist-review --host 127.0.0.1 --port 5188 --strictPort

In another terminal:

    npm run test:production
    npm run test:recruitment-production

TEST_BASE_URL and TEST_OUTPUT_DIR can select a different server and output folder. These suites block the shared-state API even when pointed at the online release.

## Hossam's desktop and phone walkthrough

1. Open https://idgate-ng.vercel.app/ in desktop Chrome/Safari, iPhone Safari and Android Chrome. Refresh and check v1.6.0 in Settings. No installation is required. Optional shortcut: Safari Share → Add to Home Screen, or Chrome menu → Add to Home screen.
2. Sign in as Hossam Kamal Fouad → Authenticate. Open the identity switcher (inside the phone navigation menu) and select the Nestle CEO role.
3. Tools → Create Vacancy: enter a recognizable test job, fill required details and choose a future validity date. Verify the message address, multiple nationalities, single residence and language choices. Select only intended test recipients for Directory alerts.
4. Save. Check that no vacancy alert was sent. Statements → Vacancy Log: display, edit, save and reload the draft. Post it and verify private complete alerts for opted-in recipients. Check an opted-out account receives none.
5. Switch to a personal account. Tools → Find Vacancy: Run with no filters, then try job name, location, preferred criteria and language filters. Change a filter and verify results change only after Run. Open the job, review all details and Apply once.
6. Switch back to the organization. Vacancy Log: open the job, shortlist the test applicant and hire if desired. Verify the linked role and employment credential, then close the test vacancy.
7. Tools → Talent Acquisition: try several values in one field and combine sections. Run, open a result and verify read-only master data. Change the target person's privacy in a separate test account, then repeat the search and profile view. Private sections must not expose values or matches.
8. On each phone, repeat the main flows with the keyboard open, in Arabic and dark mode. Check tap targets, selectors, dialogs and absence of sideways scrolling. Also check messages, Statements and an Excel download from the previous release.

Use clearly labelled test data. Report device/browser, active identity, screen, steps, expected/actual result, and an optional screenshot. Automated checks use emulated devices; physical iPhone/Android and cross-device delivery remain Hossam's final acceptance checks.
