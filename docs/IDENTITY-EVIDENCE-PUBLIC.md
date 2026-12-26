# Test evidence and release record

These results describe the **v1.13.0 identity pilot baseline**, application source **0a2cb49**, published build **1798315248050**. They are recorded release checks, not a live monitoring dashboard or external certification. Publishing this report does not imply the entire test suite was rerun for the webpage.

[Download the evidence summary](./evidence-summary.json) or inspect the [individual security-check outcomes](./evidence/security-checks.json) and [browser, database and rollback outcomes](./evidence/browser-and-rollback.json). The downloadable files contain selected test names, methods and results from the recorded test artifacts.

## Results at a glance

| Check | Recorded result | What it establishes |
| --- | --- | --- |
| Security and provider tests | 26 passed; 0 failed | Passkey signatures, session/challenge controls, recovery and provider-adapter safeguards under isolated tests |
| Existing server, helper and merge tests | 83 passed; 0 failed | Existing persistence, merge and helper behavior after dependency changes |
| Full browser regression | 414 cases: 413 passed; 1 development-cache failure | Broad Chromium/WebKit regression coverage; the failure is explained below |
| Focused calendar rerun | 12 passed | Both time zones and both browser engines, repeated three times |
| Additional provider-review UI cases | 2 passed separately | Manual-review status can refresh only from a returned server decision |
| Compiled UI and real API, isolated PGlite database | 12 checks passed | Real passkey ceremonies and security controls through the compiled UI |
| Compiled UI and real API, temporary Neon branch | 13 checks passed | The same flows plus unchanged pre-existing non-identity data |
| Feature rollback | 6 checks passed | Disabling preserves data; re-enabling restores the same pilot records |
| Staged hosted journeys | 12 passed | Pilot availability, Classic navigation/Excel export and requirement 19 at desktop/mobile sizes |
| Public-host pilot journeys | 4 passed | Chromium/WebKit at 1440px and 320px, with no browser errors or horizontal overflow |

There were **416 distinct browser cases exercised**: the 414-case regression and two later cases. This is not a claim that 416 cases passed in a single uninterrupted run. Reruns and overlapping checks are not added together into one headline pass count.

## The browser failure and its resolution

The WebKit Africa/Cairo calendar case failed before its assertions ran. Its retained network trace showed a development-server **HTTP 504 “Outdated Optimize Dep”** response while loading React/Router, followed by a cancelled module import.

Both Toronto and Cairo cases were then rerun in Chromium and WebKit, three times each: **12 of 12 passed**. No calendar code or assertion was changed to suppress the failure.

A separate navigation race found during the React Router upgrade was fixed by preserving synchronous Classic hash navigation. Nine targeted Advertising cases passed after that fix; the full regression used the corrected behavior.

## Security controls exercised

- WebAuthn signatures, exact origins, challenge expiry, replay prevention and authenticator ownership.
- Secure server sessions, CSRF checks, recent authentication, inactivity/absolute expiry and session revocation.
- Passkey addition/removal, concurrent deletion and protection of the final working key.
- Hashed, single-use recovery codes; a restricted 24-hour recovery flow; cancellation; invalidation of old keys, sessions and evidence.
- SMS consent, attempt/expiry limits, quotas, replay protection and rejection of mismatched provider references.
- Signed proofing responses, exact provider/session/subject binding, test/live provenance and fixed evidence expiry.
- Rejection of client-supplied verification claims, demo headers and stale sessions.
- Revocation/recovery races, evidence-removal ownership and bounded cleanup of expired transient records.

An additional adversarial code review led to fixes for stale-session recovery mutations, provider-response races, stale evidence renewal, test-to-live evidence promotion, account-switch secret retention and anti-framing. That was development review, **not an independent penetration test**.

## How the checks were run

The compiled UI/API tests used Chromium **virtual authenticators** to perform real WebAuthn cryptographic ceremonies against isolated databases, without intercepting the identity API. There were no browser errors in those runs. A temporary Neon QA branch was deleted after testing; every pre-existing non-identity table retained the same fingerprint.

Business browser tests and hosted Classic journeys used isolated or intercepted API responses to avoid writing fixtures to the shared live workspace. Provider-adapter tests used controlled responses. Automated recovery-time tests controlled the test clock; they do not constitute a 24-hour observation of a real user.

Public-host checks confirmed the correct availability states, rejection of a foreign origin and rejection of attempts to impersonate a user through Classic demo headers. The production endpoint advertised passkeys available and SMS/document proofing unavailable.

No real SMS was sent, no identity document or selfie was uploaded, and no biometric match accuracy, liveness accuracy or government-identity federation was tested. Mobile browser viewports do not certify a physical iPhone or Android device.

## Data preservation and reversibility

Six rollback checks covered a disabled server that rejects before database access, four Chromium/WebKit desktop/mobile journeys, and re-enabling the pilot. Classic records and pilot records remained byte-identical during feature-off checks. Re-enabling recovered the same subject, passkey, recovery codes and evidence.

The release adds separate identity records and keeps the prior source and deployment available. A read-only production comparison found every pre-release workspace record unchanged, with eight newer personal records preserved. No older snapshot was restored over newer work.

Reverting application code preserves stored data; it cannot reverse a deliberately completed recovery, a removed passkey or processing already performed by an external provider. The pilot remains separate from Classic’s shared demonstration identities and from Studio.

## Build, dependencies and operational observation

Application and server TypeScript checks passed. Both enabled and disabled production builds passed; the existing large-bundle advisory remains. At release, the production dependency audit reported **zero known vulnerabilities**. Development tooling still had transitive advisories; this audit is a point-in-time result, not a promise about all current or future dependencies.

A bounded 15-minute query of runtime errors returned no matching entries, excluded intervals or additional pages. It does not establish continuous monitoring or long-term availability.

## Evidence boundaries

The downloadable summaries exclude private logs, database snapshots, account records, session material and recovery secrets. They provide the recorded outcomes and test methods needed to review the pilot without publishing customer or security data. They are not signed third-party attestations.

Still outstanding are real-device passkey acceptance, contracted live/sandbox SMS and proofing validation, document-country coverage, measured biometric accuracy and attack testing, organization verification, independent penetration testing, and the operational/privacy requirements described in the research and testing guide.
