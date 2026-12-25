# Requirement 19 rollback

Requirement 19 is isolated on branch feature/concept-19. Annotated tag pre-concept-19-v1.11.0 preserves the untouched starting point f7d8932. Studio remains separate.

## Restore the previous application

The previous immutable production deployment is:

https://idgate-5o0q7husq-mhisham744s-projects.vercel.app

Deployment ID: dpl_7QtnUfRSNqGM4VhTEXqjdMJG45R5.

    npx vercel promote https://idgate-5o0q7husq-mhisham744s-projects.vercel.app --yes

This restores v1.11.0 without replacing the shared workspace. For a source checkout, create a new branch from pre-concept-19-v1.11.0. Do not reset a working directory containing newer edits.

## Disable only requirement 19

Build with VITE_CONCEPT_19_ENABLED=false. Also set IDGATE_CONCEPT_19_ENABLED=false on the deployment's server functions so future expiry messages use the previous bilingual format and new Note Store uploads are disabled.

    VITE_CONCEPT_19_ENABLED=false npm run build
    npx vercel deploy --prod --skip-domain --yes --build-env VITE_CONCEPT_19_ENABLED=false --env IDGATE_CONCEPT_19_ENABLED=false

Test the staged URL before promoting that exact deployment. This restores the previous delegation-profile list, area eligibility, entity-level node editing, Directory tabs and legacy Position/Additional Code display. Note Store and link-level V.Code controls are hidden. Requirements 16–18 remain independent.

No persistence-version bump or destructive migration is used. Saved link structures, V.Code titles/values, entity classes, notes, attachment references, delegation records and legacy entity assignments stay in the workspace. Existing relation-class records remain editable with their saved class during rollback. Re-enabling restores the new views.

Legacy links fall back to their existing entity structure until a link-specific assignment is saved. An explicit empty link assignment means no nodes; it does not inherit the entity. Rolling back deliberately uses the old entity structure for routing. New link assignments are retained for re-enabling but will not govern routing in the older behavior.

Actions deliberately performed after rollback follow the earlier rules. For example, re-linking an account can replace its link record. Application rollback does not undo business actions, recall messages or reconstruct deleted notes/profiles. Existing expiry messages are preserved; the language change applies to newly generated messages.

## File storage

The only additive database table is idgate_note_files, created lazily by the Note Store API. It shares the existing 48 MiB attachment budget with Marketing media. Files are limited to 3 MiB each and five per note. Bytes are stored separately from shared snapshots and downloaded on demand.

Leave the table and budget records in place during rollback. No table drop, budget reset or file deletion is needed. Owner-scoped requests under the existing demo identity model can still retrieve retained attachments from a feature-off build; new uploads are disabled. Older immutable deployments have no Note Store API, but switching back to v1.12.0 restores access to retained files.

Deleting a note removes its log record, while its uploaded files remain retained. This avoids invalidating existing backups. JSON workspace backups preserve attachment references; they are not standalone binary-file exports.

## Backup checkpoint

The pre-change read-only live snapshot is held outside the repository:

    /Users/I334056/.codex/backups/idgate-ng/pre-concept-19-v1.11.0/

Revision 660; 463791 bytes; SHA256 d45d07cd416e9d3ef6481d375ffe8992cb2628fc10d8ba0feb1b09527b070e35. Directory mode 0700 and files 0600. Take a fresh backup before restoring data; never replace newer business changes with this older snapshot just to roll back application code.

Fresh pre- and post-promotion snapshots are retained in pre-concept-19-promotion and post-concept-19-promotion under that same backup root. The pre-promotion snapshot matches revision 660. The post-promotion snapshot is revision 661; its only data difference is one added read receipt on an existing message. Do not roll back that read receipt when changing the application release.

## Repeat the compiled rollback check

    VITE_CONCEPT_19_ENABLED=false npx vite build --outDir /tmp/idgate-concept19-off-dist
    npx vite preview --host 127.0.0.1 --port 5190 --outDir /tmp/idgate-concept19-off-dist
    TEST_BASE_URL=http://127.0.0.1:5190 TEST_ROLLBACK=true node tests/concept19-production.mjs

The tests intercept every API request. They verify old controls and retained notes, classes, per-link codes/structures and legacy entity data at desktop and 320px widths in Chromium and WebKit.
