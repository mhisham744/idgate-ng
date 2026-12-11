# Classic app — Tools, Statements and navigation review

Scope: the supplied 7/17, 8/17, 9/17 and formatting requirements. This work is in the classic app; Studio is separate. Review date: December 10, 2026.

## Implemented behavior

- Personal accounts can create notifications. Signature selection is removed. Other Notes require a response. Notification and valuation type labels match the request.
- Voting and Election have a required Description after Type. Every Election section has a required Section Description.
- Statements includes Vacancy Log after Freeze. An active organization can display, edit and publish its saved vacancies, and display posted vacancies. Draft saving does not alert candidates; publishing does so once.
- Notification updates, broadcasts, private clarification/replies, freeze changes, cancellation and deadline events remain unread until the relevant identity reads them. Automatic events have no reply action.
- All four note types offer sender Download as a real Excel workbook, including summary, recipients and status history. Once all recipients close a note, Edit, Freeze, Message all and Cancel are disabled.
- Assessment deadlines close unfinished recipients as Not Respond. Results use the complete recipient count. Assessment editing changes only the target date.
- Pending shows status totals. Duties shows only the active account's own open subjects and status, even when the inbox combines identities.
- Sidebar identity is first. Resource links and the Identity & organization heading are removed. Identity Wallet is directly after Digital Tawkeel in Settings. Duplicate identity fields are removed from Home and Tools.
- Tools and Settings sections follow the requested vertical order at desktop and mobile widths.

## Verification evidence

Tests use fresh, isolated browser contexts and block shared-state API writes. Existing user browser data is preserved.

Final results: 18 lifecycle checks, 4 timezone/date checks, 30 UI cases, 2 Statements suites with 14 real Excel downloads, and 4 compiled-build smoke cases passed. TypeScript, production build and whitespace checks passed. The initial test setup/selector issues were corrected and affected checks rerun successfully.

| Area | Coverage |
| --- | --- |
| Lifecycle | Chromium and WebKit: all personal notification kinds; actionable Other; unread lifecycle; private threads and ownership; all three assessment deadlines; date-only editing; terminal guards; ordinary overdue notes; current host audit attribution |
| Creation and navigation | 30 cases across Chromium/WebKit; desktop 1440px and mobile 390px/320px; English/Arabic; light/dark; form submission; requested labels/order; wallet destination; active-account Duties; no horizontal overflow in checked views |
| Vacancy Log | Chromium/WebKit: save → edit → reload → display → publish; authorization guards; candidate alert uniqueness; 320px Arabic/dark layout |
| Statements and downloads | Chromium/WebKit: unread clearing, all-recipient results, date-only editing, closed sender controls and actual XLSX downloads; workbook metadata, recipients, history, percentages and styling checked after reading files back |
| Spreadsheet language | English and Arabic report generation for Notification, Valuation, Voting and Election; empty recipient boundary |
| Calendar dates | Date-only targets retain their chosen day in Toronto and Cairo; real timestamps continue to use the viewer's timezone, in Chromium and WebKit |
| Compiled build | Chromium/WebKit at 1440px and 320px: real sign-in, six main destinations, no page overflow, and a downloaded XLSX workbook read back successfully |

These checks use browser engines and emulated mobile viewports. They are not a substitute for a final check on physical iPhone and Android devices. The local preview stores data in that browser; remote cross-device delivery depends on the separately deployed shared-state service and was not changed or exercised against live data in this review.

## Repeat the automated checks

    npm install
    npx playwright install chromium webkit
    npm run typecheck
    npm run test:e2e

The lifecycle suite starts a private Vite server on port 5187 if needed. For UI checks, keep that private development server running:

    npm run dev -- --host 127.0.0.1 --port 5187 --strictPort

In another terminal:

    npm run test:ui
    npm run test:statements

Optional UI filters:

    TEST_FILTER="assessment descriptions" npm run test:ui
    TEST_FILTER="pending summary" npm run test:ui

Reports/screenshots default to /tmp/idgate-concept-7-9; use TEST_OUTPUT_DIR to change that location. TEST_BASE_URL changes the test server URL.

For the compiled-build smoke test, build and serve a separate review folder, then run the smoke test in another terminal:

    npm run build -- --outDir dist-review
    npm run preview -- --outDir dist-review --host 127.0.0.1 --port 5188 --strictPort
    npm run test:production

## Hossam's walkthrough

1. Open the classic preview and sign in as Hossam. Check the sidebar identity control, Tools section order, and Settings → Digital Tawkeel → Identity Wallet. On a phone, use the navigation menu to switch identity.
2. From Tools → Notification, create an Other Note addressed to a connected test account. Confirm there is no signature field. Switch to the recipient and confirm it appears as an open item in Statements and Duties.
3. As sender, try Edit, Freeze/Unfreeze and Message all. As recipient, open the note after each change and check that the unread highlight clears. Use Clarify and reply from the other account. Test Cancel on a separate note.
4. Create a Valuation, Voting and Election. Give Voting/Election descriptions and give every Election section a title. Submit one recipient's response and leave another unfinished. Set a near-future deadline and check that the unfinished recipient becomes Not Respond after the deadline, including after returning to the app.
5. Download each note type as Excel. Check subject/type, target information, recipients, results and history. Check that an unfinished selection is still Pending. Close every recipient of another note and confirm the four mutation buttons are disabled while Download remains available.
6. Switch to an organization identity. Create and save a vacancy. Open Statements → Vacancy Log, edit it, reload and display it, then publish it. Check it remains listed as posted and its draft controls disappear.
7. Repeat the key flows in iPhone Safari and Android Chrome, including Arabic and dark appearance. Forms, folders, result summaries and action buttons should fit the screen without horizontal scrolling. On iPhone, find the downloaded workbook in Safari Downloads/Files; on Android, use Chrome Downloads or the Files app.

Record any issue with account/role, screen, steps, expected result and what actually happened. Use a screenshot when helpful.
