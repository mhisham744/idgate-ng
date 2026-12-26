# Identity pilot verification

Scope: Classic v1.13.0 with an isolated identity pilot. Studio and Classic shared-world records are not migrated into authenticated identities. Remote SMS/document/biometric providers remain unconfigured and fail closed.

## Completed checks

- 26 security/provider tests passed. These cover actual WebAuthn signatures, origin/challenge/replay rejection, CSRF, session expiry/revocation, credential ownership/last-key protection, recovery generation races, single-use codes, restricted 24-hour recovery, quotas, consent, provider signature/subject binding, test/live provenance, fixed evidence expiry, revocation during provider response and evidence erasure ownership.
- 83 existing server/helper/merge cases passed after the dependency update.
- Actual compiled UI against PGlite: 12 checks passed. Against the temporary Neon QA branch: 13 passed, with no browser API interception. Registration, discoverable login, additional keys, removal, step-up, recovery download and session revocation used Chromium virtual authenticators through the real API.
- All pre-existing non-identity tables in the Neon QA branch retained identical fingerprints. The temporary branch was used only for this release's tests and was deleted after verification.
- The full Chromium/WebKit browser regression ran 414 cases: 413 passed and one WebKit Cairo case failed before assertions because Vite returned HTTP 504 "Outdated Optimize Dep" while loading React/Router. A focused rerun of both time zones in both engines, repeated three times, passed all 12 checks without a code change. Two additional manual-review refresh cases passed separately, bringing the distinct browser cases exercised to 416. These counts include mocked business/provider responses and do not represent live biometric/vendor validation.
- Six rollback checks passed: disabled server rejects before database access; four compiled Chromium/WebKit desktop/320px journeys preserve Classic and pilot records byte-for-byte; re-enabling restores the same subject, key, recovery codes and evidence. Prior Classic entry behavior is restored and the disabled route never calls the identity API.
- Twelve staged hosted journeys passed: pilot availability/mobile layout, Classic navigation/Excel export, and requirement 19, each in both engines at desktop/320px. The pilot's real API reports passkeys available and providers unavailable; bad origins and demo-header impersonation are rejected. Business journeys intercept all API calls and cannot write fixtures to the live workspace.
- After promotion, four public-host pilot journeys passed in Chromium/WebKit at 1440px/320px, with no horizontal overflow or browser errors. The public version is 1.13.0, build 1798315248050. Actual API checks again confirmed provider unavailability, origin rejection and rejection of demo-header impersonation.
- A read-only post-release production snapshot found all pre-release records unchanged, with eight additional personal records in the newer workspace revision (735 → 744). Those newer records were preserved; no older snapshot was restored. The private before/after backups and comparison are outside the repository.
- A bounded 15-minute runtime-error query returned zero matching entries, with no excluded intervals or additional pages. This is a release observation, not continuous monitoring.
- Production dependency audit: zero reported vulnerabilities. Development dependency audit still reports transitive advisories in Vercel build/type tooling and archive/glob packages. The public app does not expose a Vite development server. This is not a claim that every dependency or future advisory is cleared.

App TypeScript and the server checks use the repository's bundler module resolution. Both enabled and disabled production builds passed. The existing large-bundle advisory remains. Real iPhone/Android passkey-provider behavior and actual vendor capture are acceptance/procurement work; browser viewport tests do not certify physical devices or biometric accuracy.

## Regression findings resolved

React Router's new default transition scheduling exposed a race between Classic sign-in and immediate hash navigation. Explicit synchronous HashRouter updates preserve existing behavior; the nine targeted Advertising cases passed after the fix. The full browser regression ran against that corrected behavior.

The calendar import failure was a transient development-cache failure, confirmed by its retained network trace; the affected assertions passed on rerun. No calendar behavior or production source was changed to suppress it.

Independent adversarial review identified and resolved stale-session recovery mutations, provider commit/recovery races, renewable stale evidence, test-mode promotion, account-switch secret retention and missing anti-framing. The reviewer found no remaining release blocker for the isolated labeled pilot with providers disabled. Commercial launch has separate requirements in the research/rollout documents.

## Artifacts and repeat

- Security: /tmp/idgate-identity-security-final.log
- Classic server regression: /tmp/idgate-identity-baseline-server.log
- Browser regression: /tmp/idgate-identity-full-regression.log
- Calendar rerun: /tmp/idgate-calendar-regression.log and /tmp/idgate-calendar-regression/
- Actual UI/API and Neon: /tmp/idgate-identity-browser/
- Feature-off: /tmp/idgate-identity-rollback/
- UI screenshots: /tmp/idgate-identity-ui-final/
- Hosted: /tmp/idgate-identity-hosted/, /tmp/idgate-identity-hosted-baseline/ and /tmp/idgate-identity-hosted-19/
- Public release: /tmp/idgate-identity-public/, /tmp/idgate-identity-public.log and /tmp/idgate-identity-promote.log
- Bounded runtime-error query: /tmp/idgate-identity-release-errors.jsonl

    npm run typecheck
    npm run test:identity
    npx playwright test
    npm run build
    node tests/identity-browser.mjs
    VITE_IDENTITY_ASSURANCE_ENABLED=false npx vite build --outDir /tmp/idgate-identity-off-dist
    # Serve the disabled build on 5270, then:
    node tests/identity-rollback.mjs

The published production deployment is https://idgate-pf0taed1u-mhisham744s-projects.vercel.app, ID dpl_EjHgR6o64J7YEnZmNU4WJ4Nbqtih, v1.13.0 build 1798315248050. Application source commit: 0a2cb49. It was staged, checked and then promoted without rebuilding to https://idgate-ng.vercel.app/. The pilot opens at https://idgate-ng.vercel.app/#/identity. Follow-up commits add test evidence and documentation only.

Neon QA requires an explicitly pinned temporary branch; never redirect the test script at production. No real SMS, facial capture or document upload was performed. Screenshots omit recovery secrets. Private snapshots and deployment environment metadata are outside the repository.
