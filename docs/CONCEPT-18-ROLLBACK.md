# Requirement 18 rollback

Requirement 18 is isolated on branch feature/concept-18. The untouched starting point is annotated tag pre-concept-18-v1.10.0 at 230d530. The previous application release is v1.10.0 / 3ed8d58. Studio is separate and unchanged.

## Restore the previous application

The prior immutable production deployment is:

https://idgate-k7yst3i4r-mhisham744s-projects.vercel.app

Deployment ID: dpl_7NaYjPTDYX7FDCNWmzV7MuR3BCWC.

    npx vercel promote https://idgate-k7yst3i4r-mhisham744s-projects.vercel.app --yes

This restores the previous application without replacing the shared workspace. Take a fresh backup before any data restoration; do not overwrite newer business changes with an older snapshot.

## Disable requirement 18 on current source

The build-time switch VITE_CONCEPT_18_ENABLED=false restores Overview, earlier address placement/search selectors, dynamic follow visibility, separate vacancy envelopes, previous Talent delegation display rules, and blank Marketing criteria. Requirements 16 and 17 remain independent.

    VITE_CONCEPT_18_ENABLED=false npm run build
    npx vercel deploy --prod --skip-domain --yes --build-env VITE_CONCEPT_18_ENABLED=false

Test the staged deployment and promote its exact URL. The feature switch needs no database migration or runtime environment change.

The optional followHistory collection stores completed follow intervals. Active follows remain in the existing follows collection. No persistence version bump or automatic rewrite is performed. Snapshot merging preserves history omitted by older devices; an explicit empty collection still represents a deliberate reset. Backups retain unknown data fields.

Disabling the feature does not delete completed intervals, posts, BCC audiences, messages, selected members or recipients. Re-enabling restores the new rules for recorded history. Actions made while running an older version use its old behavior; historical unfollows predating requirement 18 cannot be reconstructed. Existing accepted contacts, explicit post audiences and organization access remain independent ways to receive posts.

Messages/posts already sent are business data. Application rollback does not recall them or manufacture separate envelopes for existing shared BCC messages. Candidate replies remain individually addressed in the existing message format.

## Private backup

Before implementation, the live read-only snapshot was saved outside the repository:

    /Users/I334056/.codex/backups/idgate-ng/pre-concept-18-v1.10.0/

Revision 561, 437261 bytes, SHA256 94400da3bc8ac76f880224a77344271b89b83f3671672a384fe5ade866b078ae. Directory mode 0700; files mode 0600. A fresh capture is also taken before promotion. No live fixtures are used in QA.

The pre-promotion capture is retained in /Users/I334056/.codex/backups/idgate-ng/pre-concept-18-promotion/ and the post-promotion capture in /Users/I334056/.codex/backups/idgate-ng/post-concept-18-promotion/. Both remain revision 561 with the same bytes and hash as the initial backup. Requirement 18 publication did not change the shared workspace.

## Verify the compiled rollback

    VITE_CONCEPT_18_ENABLED=false npx vite build --outDir /tmp/idgate-concept18-off-dist
    npx vite preview --host 127.0.0.1 --port 5190 --outDir /tmp/idgate-concept18-off-dist
    TEST_BASE_URL=http://127.0.0.1:5190 TEST_ROLLBACK=true node tests/concept18-production.mjs

Compiled tests intercept all API routes and use disposable browser fixtures. They verify previous UI behavior and retained saved data after reload.
