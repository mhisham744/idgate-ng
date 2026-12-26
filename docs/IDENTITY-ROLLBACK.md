# Reversible identity assurance release

The annotated **pre-identity-pilot-v1.12.0** tag preserves the source before branch feature/identity-assurance. Studio is untouched.

Previous immutable production release:

https://idgate-pu1tnzeut-mhisham744s-projects.vercel.app

## Disable the pilot

Build with VITE_IDENTITY_ASSURANCE_ENABLED=false and deploy with IDGATE_IDENTITY_ENABLED=false. The client hides its route/links and restores prior entry text; the API returns 404 before database access. No keys, recovery codes or evidence are deleted.

Re-enable on the same hostname so passkeys retain their relying-party scope. Expired sessions require signing in again.

This release adds two non-secret Vercel Production configuration values: IDGATE_IDENTITY_ENABLED=true and IDGATE_IDENTITY_ORIGIN=https://idgate-ng.vercel.app. For a feature-only rollback, explicitly change the first to false and redeploy alongside the disabled client build. Restoring v1.12.0 is unaffected by these variables because that version has no identity API.

## Restore the exact previous release

From the linked idgate-ng directory:

    npx vercel promote https://idgate-pu1tnzeut-mhisham744s-projects.vercel.app --yes

For source work, create a branch from pre-identity-pilot-v1.12.0; do not reset a working tree with newer edits. The checkpoint also preserves the prior dependency lockfile.

## Preserve data

All new tables use the idgate_identity_ prefix. There is no replacement/destructive migration or identity mapping into Classic shared state. Leave the tables intact on rollback.

Code rollback does not reverse sent SMS, provider processing, consent, deliberate key removal, completed recovery or business actions. Never restore an old shared snapshot over newer business changes. Recovery intentionally invalidates old keys/evidence; do not undo it by restoring stale security rows.

Disabling the API stops new work but does not cancel or erase existing third-party processing. Follow the contracted provider procedure for that.

Private backups/temporary branch credentials are outside source control under /Users/I334056/.codex/backups/idgate-ng/identity-assurance/. Never include them in customer handoffs.
