# Requirement 19 acceptance testing

Classic app: https://idgate-ng.vercel.app/

Refresh once before testing and check that Settings shows version 1.12.0. Use the same link in Safari on iPhone and Chrome on Android. If an installed home-screen copy still shows the earlier version, close it and reopen the browser link.

1. **Organization / step 4:** create a delegation profile, display it, edit amount/authorization count and subject, cancel an edit, then delete a test profile. Confirm updates remain after refresh.
2. **Communication area:** from an organization's administrator's personal account, create another organization in its existing area. From an ordinary person's personal account, verify that this used area is unavailable. A person can create their first organization in a new area they created.
3. **Virtual entity / step 6:** confirm the four structure fields have moved out of this step and all eight new Vendor/Customer/Government/Other Relation classes are offered. Display a virtual entity and confirm Position Code and Additional Code are absent.
4. **Link request:** use an authorized virtual account, select an entity and find a person. Choose that person's four structure nodes. Rename and fill some of V.Code 1–10; leave others empty and try a value with leading zeroes. Have the recipient accept using their personal account.
5. **Personal master data:** inspect the linked virtual account. Verify its full address, assigned structures and named V.Codes. Link a second person to the same entity with different nodes/codes; confirm each person's data and node directory remain distinct.
6. **Relation directories:** try Vendor, Customer, Gov. Auth. and Other Relation accounts. Each should show only People and its matching Admin class. Switch to a regular account and confirm the usual tabs return.
7. **Note Store:** open Settings → Note Store, immediately after Post Store. Choose a directory account, enter a subject and text/numbers, and attach an image or document. Save, search by account name, display/download, edit and delete. Confirm saved notes/files remain after refresh and on another device using the same person and account. Files: up to five per note, 3 MB each. Notes are scoped to the person and active account.
8. **Expiry notices:** with a disposable test link or delegation reaching its expiry, verify automatic unlink/removal and an English no-reply message. Older notices retain their original text.

Please report the account used, screen, expected result and actual result. A screenshot or short recording helps with mobile issues. Avoid deleting real organization data while testing.

Requirement 19 has a saved pre-change release, a feature switch and a [rollback guide](CONCEPT-19-ROLLBACK.md).

## Short email draft

Subject: IDGate — requirement 19 ready for testing

Hi Hossam,

Requirement 19 is ready to test: https://idgate-ng.vercel.app/

Please refresh once and check version 1.12.0. The update includes Note Store, delegation-profile editing, structures and custom codes on linked accounts, and the new relation classes/directories. Please try it on desktop, iPhone and Android and send me any issues you find. All changes have a rollback option.

Thanks,
