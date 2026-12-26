# Changelog

Version history for IDGate. Every deploy is a tagged, revertible release.

**Convention (per deploy):**
1. Bump `version` in `package.json` (semver).
2. Add an entry below summarizing the change.
3. Commit, push, then tag the release commit: `git tag -a vX.Y.Z -m "vX.Y.Z" && git push origin vX.Y.Z`.

**Reverting:**
- **Code:** check out / redeploy a previous tag (`git checkout vX.Y.Z`).
- **Live site (fastest):** Vercel dashboard → the project → Deployments → **Instant Rollback** / promote a previous deployment. Every push is kept as an immutable deployment.

The in-app version is shown in Settings; the per-build `version.json` also carries it.

---

## v1.15.0 — Business news and a welcoming Home feed

- Redesigned Business News around readable headlines, publisher attribution and compact controls, with the full digest available on demand.
- Replaced the empty Home feed with an IDGate welcome post and working actions to start following people or writing an update.
- Welcome content is shown only when the selected feed is empty and does not create shared records or change follow history.
- Preserved the v1.14.0 source checkpoint and immutable production deployment for rollback; no database migration.

## v1.14.0 — Mobile mailboxes and personal Home actions

- Messages and Statements share a compact mobile mailbox switcher. Folder choices open in a sheet; duplicate page headings and permanent folder grids no longer push correspondence below the fold.
- Message labels and advanced/unread filters remain available on demand. Search, counts, compose actions and the desktop layouts retain their functionality.
- Mobile Pending, Duties, Calendar and Status appear only on Home. Their cross-account aggregation is unchanged; desktop retains the activity bar across the workspace.
- Home places Follow people beside the network heading and uses each person's saved Quick Access order and permissions. Empty selections render nothing, and larger selections open a complete shortcut list.
- Added the UAE PASS YouTube channel to the published identity research and its downloadable source.
- Preserved the v1.13.1 source and immutable deployment for rollback. This release changes presentation only; no business-data or identity migration.

## v1.13.1 — Published identity research and testing guide

- Published the complete identity research, primary sources, phone-testing instructions and release verification evidence at /identity-report/.
- Added mobile reading navigation, printable layout and downloadable research/evidence. The public page has no dependency on shared workspace data or identity sessions.
- Linked the report from the identity pilot. Evidence describes the v1.13.0 baseline and preserves its limitations and resolved development-cache failure.
- Kept the v1.13.0 production deployment available for rollback. No identity or business-data migration.

## v1.13.0 — Identity assurance pilot

- Added a separate, reversible Identity Assurance experience with real WebAuthn passkeys, server sessions, fresh authentication for sensitive changes, credential management, revocation, one-time recovery codes and a restricted recovery waiting period.
- Added consent-gated Twilio phone and Veriff document/selfie provider adapters. Unconfigured providers stay unavailable. Signed provider evidence is bound to its subject, session, integration, environment and original verification date; recovery invalidates prior assurance. No raw identity documents or biometrics enter the shared workspace.
- Kept personal proofing, authentication and organization authority separate. Classic remains an explicitly labeled demo; existing virtual roles and sample verification do not gain real assurance. Studio is untouched.
- Added official-source research, procurement/production prerequisites, phone-testing instructions, isolated security/provider tests, live-WebAuthn browser tests and rollback documentation. New database tables are additive.
- Patched production dependencies, upgraded Vite/React Router and preserved synchronous Classic navigation. Added anti-framing and privacy headers. The prior source/lockfile and production release are preserved for rollback.

## v1.12.0 — Requirement 19

- Organization setup supports displaying, editing and deleting delegation profiles. Existing communication areas can be reused only by personal accounts administering an organization in that area; first-use areas and existing owned drafts remain supported.
- Corporate, Relation, Organization and Geographical nodes are assigned when linking each person. Ten optional V.Code fields support custom titles and preserve text, numbers and leading zeroes. Personal Master Data shows each person's assignments and codes.
- Added Vendor, Customer, Gov. Auth. and Other Relation classes plus their four Admin classes. Their directories show only People in the matching administrator class. Legacy Position Code and Additional Code fields are hidden without deleting saved values.
- Settings includes Note Store after Post Store, with account selection, subject, text/numbers, image/document upload, download, searchable log and edit/delete. Durable attachment bytes stay outside workspace snapshots and share the existing bounded Neon media budget.
- Newly generated link/delegation expiry notices use English text. Existing notices are preserved.
- Requirement 19 has independent client/server switches, an untouched release tag, private backup and documented rollback. Saved new data survives feature-off builds; failed link, profile, organization and note saves preserve data for retry. Studio remains unchanged.

## v1.11.0 — Requirement 18

- Classic navigation now calls Overview Home. Every Personal Master Data virtual account displays its full address directly after the organization.
- Link and Contact requests show matching accounts only after typing a name, internal code or mobile number. Group members and Vacancy Directory alerts use searchable multiple-selection chips.
- Follow delivery starts at the follow date. Unfollow keeps previously received posts, stops future delivery, and refollow excludes the gap. Completed follow windows persist without rewriting existing snapshots; independent contact and explicit-audience access still applies.
- Each vacancy publication sends one message with all eligible, opted-in candidates in BCC, with deduplicated recipients and private candidate/sender replies. Publication and its message save atomically.
- Talent Acquisition no longer shows virtual-account delegations. Marketing defaults Gender, Age, Nationality 1/2/3, Residence country and Mother tongue to Any while preserving privacy for specific criteria.
- A separate requirement-18 switch, source rollback tag, immutable prior deployment and private data backups support rollback without deleting stored posts, messages or history. Studio remains unchanged.

## v1.10.0 — Requirement 17

- Automatic Active/Busy/Away/Closed presence appears in the top bar, Directory and recipient pickers. Multiple sessions use expiring, ordered Neon heartbeats outside shared-state snapshots.
- The top bar aggregates all held accounts regardless of Unified Inbox. Its note links open the corresponding account's item without changing the saved inbox preference.
- Communication areas gain immutable, unique 12-character mixed letter/digit codes. A read-only Organization identity tab shows descriptions and codes; Personal Master Data lists each host's full virtual address.
- Vacancy alerts use individual BCC envelopes with private replies. Publication and alerts save atomically, with rollback on browser-storage failure.
- Expired virtual links are unlinked and expired delegations removed, with deterministic no-reply messages and retained expiry history. Shared-state reads check small expiry metadata; unchanged polling still returns 304 without reading the workspace payload.
- Authorized Com. Admin. accounts send Statement or Declaration Announcements to current Directory accounts, groups and nodes as private no-reply messages.
- Settings now names Mandate and Credential Wallet, places Verify with IDGate after the wallet, and places Connected services after Preferences. Old links and saved shortcut IDs continue to work; shortcuts stay empty by default.
- Requirement 17 has a separate rollback switch, a pre-release tag, the previous immutable deployment and private data backups. Studio remains unchanged.

## v1.9.0 — 2026-12-14
Requirement 16: organization communication and targeted publishing, with a reversible release.

- IDGate Code moves into Settings → Identity & access after the address. Existing saved shortcuts and old links still open the code. Publishing Note is hidden from Tools.
- Authorized virtual accounts issue One Entry or Multiple Entry passes with inclusive date ranges, an exact recipient address, a QR code delivered by a private no-reply message, and a status log with an active-only filter.
- Virtual entities gain an Entity Class. Organization setup and a management tab after Delegations gain Marketing Services, inactive by default, with a dedicated scoped edit permission.
- IDGate Note sends Notification, Requirements or Complaint descriptions to reachable active Com. Admin. accounts, with the existing task-note response and closure lifecycle.
- Advertising supports Advertising/Publishing posts, Directory accounts/groups/nodes, required demographic filters, optional education/career criteria, images and videos up to 10 seconds, and automatic Post Store saving. Marketing Services and role authorization are required at send time.
- Campaign media uses an additive bounded Neon table, immutable URLs and Safari byte ranges; files stay out of shared-state polling. Files are limited to 3 MiB and the shared media allowance is 48 MiB, without a paid upgrade.
- A build-time feature switch hides requirement 16 without deleting its records. Persistence version stays unchanged; older snapshots and concurrent first-pass creation preserve the new collection. Role permission profiles must belong to the same organization.

## v1.8.1 — 2026-12-13

- Quick Access starts empty for users who have not chosen shortcuts. Existing saved selections are preserved; suggested shortcuts are available only through the explicit Reset suggestions action.

## v1.8.0 — 2026-12-13
Personal Quick Access for the classic app.

- Quick Access returns below Workspace in the desktop sidebar and phone navigation. Each person can choose from 17 destinations, search in English or Arabic, add/remove shortcuts, change their order, clear the list or restore suggestions.
- A pin button on supported pages adds or removes that page immediately. Saved choices reload for the signed-in person and remain consistent across their personal and organization identities.
- Workspace permissions control which shortcuts can open without deleting the saved selection. Switching people or workspaces discards an open editor draft.
- Preferences use existing shared sync. Different people’s edits merge independently; conflicting changes to one person’s ordered list are flagged for review. An open editor adopts new choices when untouched and preserves an edited draft for explicit resolution. Browser storage failures retain the draft and allow retry.
- Responsive English/Arabic layouts support touch and keyboard use, light/dark themes and narrow phones without horizontal scrolling.

## v1.7.0 — 2026-12-12
Concept Notes 13/17–15/17 and free shared-storage recovery.

- Authorization Profile now has five bilingual sections with nested actions, search, bulk selection and scoped create/edit/display permissions. Existing profiles and administrator bootstrap remain compatible.
- Delegation Share searches Directory accounts only after typing, keeps separate sent/received logs with full details, and sends private no-reply notices when authority changes or ends. Sharing information no longer creates a Digital Tawkeel.
- Digital Tawkeel includes optional remarks, validity and authorization counts in grants, cards and forwarded details. The grant picker shows only the subject; legacy informational shares are excluded from grant lists without deleting signed audit records.

- Shared data and new WhatsApp thread storage can use a dedicated Neon Free database, removing the suspended Redis database from the active storage path. Existing Redis data is retained.
- Active devices check only a revision every 30 seconds and download the compressed stored snapshot only when it changes. Hidden and idle tabs stop polling; failed requests back off.
- Old app tabs are rejected before database access until refreshed, preventing legacy full-state polling from exhausting the replacement database.
- Writes check the current revision atomically. Independent edits merge; conflicting edits remain local for review. Offline edits persist across reloads and changes made during a write remain queued.
- Outages show a visible notice with a local backup download. An empty replacement database requires reviewed recovery from an existing device or backup; fresh demo data is never automatically uploaded.
- IndexedDB stores the sync baseline separately from browser app storage. First-time migration preserves differing local copies for review; storage failures pause sync; unfamiliar collections survive older clients.
- Added isolated PostgreSQL concurrency/API tests and Chromium/WebKit sync, offline, conflict and recovery checks. No paid plan upgrade or real message sends are required.

## v1.6.0 — 2026-12-11
Concept Notes 10/17–12/17: vacancy creation, vacancy search and talent acquisition.

- Create Vacancy, Find Vacancy and Statements → Vacancy Log have separate screens and workflows. Draft editing, publishing, applications, shortlisting, hiring and employment credentials remain available.
- Vacancy creation includes the creator's read-only message address, multiple nationalities, one residence country, mother tongue and two additional languages. Language and country selectors use actual names.
- Optional Directory alerts and matching-candidate alerts respect vacancy-notification preferences. Publication sends a separate complete Job Details message to each eligible account, with duplicate recipients removed; Save sends nothing.
- Find Vacancy has all requested Job Details and Preferred Criteria filters, applied explicitly with Run. Visibility and expiry are checked before matching; details open by tap, double-click or keyboard.
- Talent Acquisition adds multiple languages, contact identifiers, education, certifications, target jobs and virtual roles/employers. Search and read-only profiles respect section privacy and role display settings.
- Tools and Settings are adjacent in navigation. Tools replaces All Tools; the eight requested tools are hidden; Delegation Share replaces Delegation Show.
- Fixed mobile selector interactions and long dialog-title wrapping. Added Chromium/WebKit coverage for recruitment lifecycles, privacy, alerts, responsive layouts and compiled-release journeys.

## v1.5.0 — 2026-12-11
Concept Notes 7/17–9/17: Tools, Statements, Pending/Duties and navigation.

- Personal accounts can create notifications without a signature field. Other Notes require a response; notification and valuation labels match the updated specification.
- Voting and Election have subject descriptions; Election sections have individual descriptions.
- Statements includes an organization-scoped Vacancy Log for saved and posted vacancies, with draft editing and one-time publication alerts.
- Unread counts include private conversations, broadcasts, edits, cancellation, freeze changes and deadlines, scoped to the identity viewing the thread.
- Notification, Valuation, Voting and Election support Excel reports with metadata, results, recipients and status history. Closed notes lock sender mutations.
- Assessments close unfinished recipients as Not Respond at their deadline, count every recipient in results, exclude unsubmitted drafts, and allow date-only edits.
- Pending shows status totals; Duties shows the active identity's own open subjects. New shared-role actions record the current human host.
- Identity moves to the top of navigation. Tools and Settings follow the requested vertical section order; Wallet follows Digital Tawkeel in Settings.
- Calendar dates retain their chosen day across timezones. Added Chromium/WebKit lifecycle, responsive UI, report and compiled-build checks, plus a business testing walkthrough.

## v1.4.0 — 2026-12-10
Bug fixes + Concept Note 5/17 (Home) + Concept Note 6/17 (Messages).

**Bug fixes**
- **Unified inbox → Home feed:** the Unified-inbox setting now scopes the Home feed too. On, you see the posts of your personal account and the virtual accounts you hold. Off, each account (personal or virtual) sees only its own posts.
- **New-message window rebuilt:** inline From/To/Cc/Bcc rows. Suggestions appear only after you start typing. Keyboard support (arrows, Enter, Tab, comma/semicolon, Backspace). No duplicates across fields. Locked subject on replies/forwards. Close guard (Keep editing / Discard / Save draft). Cmd/Ctrl+Enter sends.
- **Create-organization flow:** the draft and step live in the URL, so reload and "Continue setup" resume the same draft. The chosen Administrator also survives a resume. Step edits are saved, and drafts can be discarded. The authorization-profile step and the Administrator position were fixed, and secondary hosts' communication areas now count.
- **Shared virtual entities:** a virtual entity held by several people shows each person **their own** identity in the identity list, addresses, presence and authored items (posts, messages, notification actions, contact requests).

- **Breadcrumb:** the “IDGate” crumb in the top bar links back to Overview.

**Concept Note 5/17 — Home**
- **Search name**: a new mandatory field after Surname, in master data and registration. Posts are signed with it.
- **Internal code** format: `First.Surname@IDGate.<nationality code><12 digits>`, with a separate counter per nationality. Legacy codes are upgraded automatically.
- **Posts:**
  - Creator-only **delete**. The post disappears for everyone, including inside re-shares.
  - The sender identity is shown once.
  - **Save** stores the post in the new **Settings › Post Store**.
  - **Forward** offers **Share now** (re-post with an optional comment) or **Message** (send it through Messages).
  - **Reply** works at comment level.
- **Home layout:** desktop drops the Quick access and Needs-your-attention blocks, which duplicated the sidebar. The page goes straight to the feed. When the sidebar is hidden (tablet and phone), a compact 4-shortcut strip appears instead. **Connection requests** moved to a badge on **Directory**, where they are accepted. It shows in the sidebar, the mobile drawer and the mobile Directory shortcut, plus a dot on the mobile menu button.
- **Home title** matches the other page titles. A new **Follow** search at the top right finds personal accounts with Follow Me on, by search name.
- **Settings › Preferences:**
  - Language drop list: العربية / English / Français / Deutsch.
  - Appearance drop list: Light / Dark.
  - Unified inbox.
  - **Follow Me**.
- **Settings › Information, News & Reports:** contains **Business News** (renamed), For this identity / All business, and the Information, News and Reports source lists.
- **Directory:** **Followers** and **Followed** tabs with counters, Unfollow, Remove follower and Follow back. Structure tabs show the virtual entity's own node plus the level below.

**Concept Note 6/17 — Messages**
- **Folders:**
  - Inbox holds received mail only; Sent holds sent mail only.
  - New **Scheduled** folder (after Starred) and **Trash** folder (after Drafts).
  - Labels show unread counts, and moving a conversation to a label removes it from its old place.
- **Unread only** filter under the search field.
- **Message actions:** Delete (to Trash), Restore, Delete forever, **Mark as unread**, **Move**. **Schedule send** works with quick picks or an exact date and time. A pending scheduled message can be deleted, and it stays hidden from recipients until it is due.
- **Recipients:**
  - People (personal or virtual), groups and structure nodes.
  - External accounts by typing their exact internal code or full virtual address.
  - Duplicates are removed across To, Cc, Bcc, groups and nodes.
- **Thread layout:**
  - The subject appears once as the title and never changes.
  - Each message shows the sender address, date and time, then To → Cc → Bcc, then the body.
  - Bcc is visible to the sender only.
- **Labels sidebar:** label names stay on one line (full name on hover). Rename/delete appear on hover or keyboard focus on desktop and stay visible on touch screens.
- **Advanced search order:** From, To, Subject, From date / To date, Has the words. It applies to Drafts too.

Note: inline strings that exist only in English and Arabic fall back to English when the UI language is French or German.

## v1.3.0 — 2026-11-16
Concept Note 4/11 — Directory & Groups rework.
- **Directory › People:** every entry is now classified **Auto** (added automatically via a shared communication area) or **Manual** (added via a contact request). Manual contacts get a **Disconnect** action that ends the connection on both sides and sends an automated no-reply notice; Auto virtuals drop off the list when they are unlinked, blocked, or deactivated.
- **Directory › Communication Structure:** the single structure tab is replaced by four tabs — **Corporate**, **Relation**, **Organization**, **Geographical** — each listing the child nodes of that kind across every organization in the active virtual's communication area.
- **Recipients:** structure child nodes are now selectable when composing a message, notification, valuation, voting, or election — picking a node sends to every virtual account attached to that node and its descendants.
- **Groups:** a per-group **Members** view (reachable by any member) lists everyone the group reaches, including its creator; an authorized virtual account can now build a group from directory people, groups, and structure child nodes. Fixed a scoping bug where a group containing one of a person's virtual accounts wrongly appeared in that person's personal directory.

## v1.2.0 — 2026-11-13
Concept Note 3/11 — Link & Contact requests, virtual-account lifecycle messaging, delegation.

- **Reject notices:** rejecting a link or contact request sends the requester (link → entity admins) an automated no-reply message.
- **Directory counter:** the Settings → Directory row shows a red badge counting incoming link/contact requests awaiting your approval.
- **Virtual lifecycle notices:** blocking/unblocking a virtual entity notifies every attached person; blocking/unblocking/unlinking a single person's virtual account notifies that person. All no-reply.
- **Link-request permission:** only an authorized virtual account can send link requests (personal accounts are prompted to switch).
- **Career history:** personal master data lists every virtual account (active + inactive) with status, dates, and its granted delegation(s) incl. validity and number of authorizations required.
- **Grant delegation:** link requests can grant multiple delegations, each with its own validity; a person's link can be edited from the organization screen to set its validity and grant delegations.

## v1.1.0 — 2026-11-12
Versioning introduced + Concept Note 2/11.

**Personal account**
- Creation: a filled Language 1 / Language 2 now requires its fluency level.
- Change: removed the mother-tongue fluency field; Language 1 & 2 (and fluency) are optional, but a filled language requires its fluency.

**Communication Area**
- Prevent creating a duplicate communication-area name under the same personal account.

**My Organization**
- Creation: Domain field is mandatory in step 1 (Corporate Master Data); multiple authorization profiles can be created in step 3.
- Display/manage: viewing/editing an organization's master data is restricted to an authorized **virtual** account (the Administrator virtual, or a virtual whose profile grants admin rights) — the personal/admin account is prompted to switch.
- Positions can be renamed while managing the organization.
- The auto-created Administrator virtual's sole linked person cannot be unlinked/blocked until a second admin person is linked.
- The Delegation Profile now shows "Number of authorization required" and "Delegate others" when adding, editing, or displaying.

## v1.0.0 — prior
Baseline (pre-versioning): the Final Test 3–8 / Concept Note 1/11 work, credentials/tawkeel/wallet/hiring/news, and cross-device sync.
