# Hossam: requirement 17 testing

Open https://idgate-ng.vercel.app/ in Safari on iPhone or Chrome on Android. Refresh once and check Settings shows v1.10.0. Use your existing account; do not clear or restore the workspace just to update the app.

To keep it on your phone: iPhone Safari → Share → Add to Home Screen; Android Chrome → menu → Add to Home screen / Install app. The same link works on desktop.

## Checks

1. **Presence:** keep two accounts open on different devices. Using the app shows green Active. Leave the first device untouched for 5 minutes: amber Busy; for 10 minutes total: gray Away. Leave or close the app: red Closed. Check the Directory and recipient search in Messages, Tools and Posts. A second open session keeps the person available.
2. **Top bar:** switch Unified Inbox off, then change between personal and virtual accounts. Pending, Duties, Calendar and the top-bar indicators should still cover all your accounts. Open a duty from another account and check it opens the correct item.
3. **Identity:** create a Communication Area. Confirm its unique 12-character letter/digit code survives refresh. Open Organization identity in an organization to see its descriptions and codes without edit/delete controls. Personal Master Data → Virtual accounts should show each full virtual address.
4. **Vacancies:** enable Vacancy Notification for two matching candidates, then publish a vacancy. Each candidate should receive a BCC alert without the other candidate's details. Reply and Reply all should reach only the sender.
5. **Expiry:** use test roles with short validity windows. After expiry, a link should unlink and notify the personal account. An expired delegation should disappear from active authority and notify the virtual account. Refresh and check no duplicate notices. Other valid hosts of the same role should remain linked.
6. **Announcement:** assign a test virtual role the Com. Admin. class and Announcement permission in its authorization profile. In Tools, open Announcement after Election. Send a Statement and a Declaration to personal/virtual accounts and a group or node. Check the description arrives as a private message with no Reply action. A role without the class or permission should not be able to send.
7. **Settings:** confirm Mandate and Credential Wallet names; Verify with IDGate immediately after the wallet; Connected services / WhatsApp test after Preferences. The old Tools wallet/verification/WhatsApp links should redirect correctly. Existing shortcuts should remain; a new user's shortcuts should be empty.
8. **Phone layout:** try English/Arabic and light/dark, the keyboard, recipient selections, long addresses and dialogs. Pages should not need horizontal scrolling.

Presence changes on the other device normally appear within 30 seconds. A force-killed browser that cannot send its close event is treated as Closed after its 75-second lease expires. Date-only account validity includes the entire last day in Egypt time. Expiry is applied during open sessions and before the next shared-state request; it does not require the expired owner to sign in.

For an issue, record the account/role, page, steps, expected result, actual result and phone/browser. These checks use in-app communications; only use the WhatsApp test if you intend to send a real external message.
