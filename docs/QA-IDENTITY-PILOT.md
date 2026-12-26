# Identity pilot verification

Scope: Classic v1.13.0 with an isolated identity pilot. Studio and Classic shared-world records are not migrated into authenticated identities. Remote SMS/document/biometric providers remain unconfigured and fail closed.

## Completed checks

- 26 security/provider suites passed. These cover actual WebAuthn signatures, origin/challenge/replay rejection, CSRF, session expiry/revocation, credential ownership/last-key protection, recovery generation races, single-use codes, restricted 24-hour recovery, quotas, consent, provider signature/subject binding, test/live provenance, fixed evidence expiry, revocation during provider response and evidence erasure ownership.
- 83 existing server/helper/merge cases passed after the dependency update.
- Actual compiled UI against PGlite: 12 checks passed. Against the temporary Neon QA branch: 13 passed, with no browser API interception. Registration, discoverable login, additional keys, removal, step-up, recovery download and session revocation used Chromium virtual authenticators through the real API.
- All pre-existing non-identity tables in the Neon QA branch retained identical fingerprints. The temporary branch was used only for this release's tests and is removed after verification.
- Four compiled feature-off route/entry checks passed: Chromium and WebKit, desktop and 320px. Prior Classic entry behavior is restored and the disabled route never calls the identity API.
- Production dependency audit: zero reported vulnerabilities. Development dependency audit still reports transitive advisories in Vercel build/type tooling and archive/glob packages. The public app does not expose a Vite development server. This is not a claim that every dependency or future advisory is cleared.

App TypeScript and the server checks use the repository's bundler module resolution. Both enabled and disabled production builds passed. The existing large-bundle advisory remains. Real iPhone/Android passkey-provider behavior and actual vendor capture are acceptance/procurement work; browser viewport tests do not certify physical devices or biometric accuracy.

## Regression findings resolved

React Router's new default transition scheduling exposed a race between Classic sign-in and immediate hash navigation. Explicit synchronous HashRouter updates preserve existing behavior; the nine targeted Advertising cases passed after the fix. The full browser regression runs against that corrected behavior.

Independent adversarial review identified and resolved stale-session recovery mutations, provider commit/recovery races, renewable stale evidence, test-mode promotion, account-switch secret retention and missing anti-framing. The reviewer found no remaining release blocker for the isolated labeled pilot with providers disabled. Commercial launch has separate requirements in the research/rollout documents.

## Artifacts and repeat

- Security: /tmp/idgate-identity-security-final.log
- Classic server regression: /tmp/idgate-identity-baseline-server.log
- Browser regression: /tmp/idgate-identity-full-regression.log
- Actual UI/API and Neon: /tmp/idgate-identity-browser/
- Feature-off: /tmp/idgate-identity-rollback/
- UI screenshots: /tmp/idgate-identity-ui-final/

    npm run typecheck
    npm run test:identity
    npx playwright test
    npm run build
    node tests/identity-browser.mjs
    VITE_IDENTITY_ASSURANCE_ENABLED=false npx vite build --outDir /tmp/idgate-identity-off-dist

Neon QA requires an explicitly pinned temporary branch; never redirect the test script at production. No real SMS, facial capture or document upload was performed. Screenshots omit recovery secrets. Private snapshots and deployment environment metadata are outside the repository.
