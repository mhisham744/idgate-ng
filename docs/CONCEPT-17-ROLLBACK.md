# Requirement 17 rollback

Requirement 17 is isolated on branch feature/concept-17. The untouched starting point is annotated tag pre-concept-17-v1.9.0 at b658708 (v1.9.0 application code: 7ac9864). Studio is separate and unchanged.

## Fast application rollback

Previous immutable production deployment:

https://idgate-j4ajmrk37-mhisham744s-projects.vercel.app

Deployment ID: dpl_Echbko28gADv96J5JKED4SnjbkLj.

Promote that deployment to restore the previous application:

    npx vercel promote https://idgate-j4ajmrk37-mhisham744s-projects.vercel.app --yes

This changes the application, not its shared test data. Retain a fresh backup before any data restoration. Never replace a newer workspace with an older backup without reviewing intervening changes.

## Disable only requirement 17

Build and deploy current source with VITE_CONCEPT_17_ENABLED=false. Use the same value in Vercel's runtime environment; IDGATE_CONCEPT_17_ENABLED=false also disables server expiry processing. Verify a staged deployment before promotion:

    VITE_CONCEPT_17_ENABLED=false npm run build
    npx vercel deploy --prod --skip-domain --yes --build-env VITE_CONCEPT_17_ENABLED=false --env VITE_CONCEPT_17_ENABLED=false

The switch restores the old Tools/Settings placements, Digital Tawkeel/Identity Wallet navigation labels, manual presence, and inbox-scoped top bar; it hides Announcement and the read-only identity tab and stops future expiry processing. Existing messages, internal codes, selected shortcut IDs and expiry history remain stored. Persistence version remains 12.

Code rollback does not silently re-link an account or re-grant an expired authority. Completed expiry transitions and notices are real data changes. Original expired links are retained, removed grants have an audit copy, and private workspace backups support a reviewed restoration when necessary. Additive database metadata, presence sessions and its supporting function/index can remain in place; do not drop tables as part of routine rollback.

## Private data backup

Pre-change live snapshot, outside the repository:

    /Users/I334056/.codex/backups/idgate-ng/pre-concept-17-v1.9.0/

Initial backup: revision 560, 434538 bytes, SHA256 acca425b9f3d719da7898ad83e0331ab763c223966f5649571f2689ef989990a. Files are mode 0600 in a mode 0700 directory. A second read-only capture was taken before promotion at the same revision and hash. It is retained under /Users/I334056/.codex/backups/idgate-ng/pre-concept-17-promotion/, alongside the post-release snapshot. Use the manifests to identify the appropriate copy.

The older requirement 16 revision-77 snapshot is not the current workspace and must not be used for this release.

## Verification

tests/concept17-production.mjs runs release and feature-off checks against compiled assets. All API routes are intercepted before the fixture starts. Serve the flag-off build on a separate port, then run:

    TEST_BASE_URL=http://127.0.0.1:5189 TEST_ROLLBACK=true node tests/concept17-production.mjs

Checks verify legacy navigation and retained announcement records, communication codes, virtual accounts, presence preferences and saved shortcuts after reload, with no automatic presence requests. Requirement 16's switch remains independent.
