# Hossam: requirement 18 testing

Open https://idgate-ng.vercel.app/ on desktop, iPhone Safari or Android Chrome. Refresh and confirm Settings shows v1.11.0. Use your existing account and workspace.

For a phone home-screen icon: iPhone Safari → Share → Add to Home Screen; Android Chrome → menu → Add to Home screen / Install app. Close and reopen an existing installed app to load the update.

1. **Home and addresses:** confirm Home in navigation. Open Settings → Personal account → Virtual accounts. Every role should show its full address immediately below its organization, including former and shared roles.
2. **Link request:** focus Find person with nothing typed. No user list should appear. Try a name, internal code and mobile number, select a match, then clear the search. Your selected person should remain visible.
3. **Contact request:** repeat the searches in Find contact. Only matching accounts eligible for a new request should appear; existing and pending contacts remain excluded.
4. **Groups:** create a test group. Search for and select two Directory members, change/clear the search, remove one chip, save, reopen and verify the members.
5. **Following:** use two personal accounts without an accepted contact between them. Publish before following, then follow and publish again. Only the later post should arrive. Unfollow: the received post stays; new posts stop. Refollow: posts from the gap stay absent, and future posts arrive. Refresh to verify persistence. Posts addressed to you directly or available through accepted contacts follow those independent access rules.
6. **Vacancy alerts:** as an authorized virtual account, search and select multiple Directory alert recipients. Enable Vacancy Notification on two candidate accounts and publish a matching vacancy. The sender should have one original message with both candidates in BCC. Neither candidate should see the other's identity. Reply and Reply all should target the sender only; a sender's private response must reach only its intended candidate.
7. **Talent Acquisition:** open a result with linked virtual accounts. Role/employer details should remain visible according to privacy settings, with no delegation subject, amount or authority details.
8. **Marketing / Advertising:** open Choose your audience. Gender, Age, Nationality 1/2/3, Residence country and Mother tongue should start as Any. Select specific criteria and check they still narrow the audience. Starting a new campaign should restore Any.
9. **Phone layout:** try English/Arabic, light/dark, search keyboards and long addresses at the phone's normal size. You should not need horizontal scrolling, and selected chips should wrap.

Use designated test accounts for messages and posts. Physical iPhone and Android acceptance remains necessary; automated browser checks do not replace these hardware checks. For a problem, send the page, account/role, steps, expected result, actual result and phone/browser.

Requirement 18 can be disabled or the prior release restored without deleting the shared workspace. See [rollback instructions](CONCEPT-18-ROLLBACK.md).
