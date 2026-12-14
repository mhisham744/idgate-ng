# Requirement 16 release and rollback

Baseline: **v1.8.1**, commit **adc82dd**, tagged **pre-concept-16-2026-12-14** before implementation. Work is isolated on **feature/concept-16**. Studio is unchanged. Both the branch and restore-point tag are backed up on origin. The published forward release is **v1.9.0**, application commit **7ac9864**, deployment **dpl_Echbko28gADv96J5JKED4SnjbkLj**.

## Immediate site rollback

Promote the preserved v1.8.1 deployment:

    vercel promote https://idgate-oj7u5lwki-mhisham744s-projects.vercel.app --yes

Deployment ID: dpl_DiUf1Yh4SPGNGtxouDXo4atzcSXA.

Alternatively use Vercel → IDGate → Deployments → that deployment → Instant Rollback. This switches application code; it must **not** restore an old database snapshot. Any new user activity remains stored. Refresh open tabs after switching versions. Requirement-16-specific controls/media rendering return when v1.9.0 is promoted again.

## Disable requirement 16 while retaining the current sync fixes

Set the existing project's production build environment variable VITE_CONCEPT_16_ENABLED=false, then build/deploy this release again. The variable is intentionally build-time for the client; changing the variable alone does not change an existing bundle. The media upload endpoint also rejects new uploads when the variable is false. Existing media remains readable.

This restores the Code card in Tools and the Publishing Note preview, hides new Pass/Note/Advertising workflows and organization controls, and rejects their new store actions. Existing optional organization fields, passes, note threads, advertising posts and shortcut choices remain stored. Set the variable to true or remove it and redeploy to re-enable.

## Source rollback

Create a separate worktree at the rollback tag and deploy it, without overwriting the feature branch:

    git worktree add ../idgate-ng-pre-concept16 pre-concept-16-2026-12-14

Do not reset or force-push the repository. The feature branch and release tag provide the forward path again. The preference for a feature-off build above keeps the newer safeguards against an older snapshot omitting Pass records.

## Data safety

No destructive migration or persistence-version bump was introduced. Entity class, marketing flag, notification subtype, message pass reference and advertising metadata are optional. The new idgatePasses collection has a safe empty default; existing organization records are not rewritten.

Campaign media uses separate additive idgate_campaign_media and idgate_campaign_media_budget tables in the existing Neon database. They are initialized on demand. Do not drop them on rollback: that would remove uploaded media. No existing table or record is replaced by the release.

A private baseline backup was saved at /Users/I334056/.codex/backups/idgate-ng/2026-12-14-pre-concept-16/, permissions 0700 directory / 0600 files. The shared-state.json file contains revision77; SHA256 e3914fd29af974f6a2f91d556f678f181b963cd3a00640e79c1cf5a62360620e. It is deliberately outside Git. A second read-only capture immediately before release confirmed revision77 and the same hash; pre-publish-verified.json retains that copy.

Database restoration is a separate recovery action that can overwrite later work. It is **not** part of code rollback and is never automatic.
