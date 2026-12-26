# Identity assurance pilot

This is a reversible security pilot alongside Classic. It does **not** turn the existing shared demonstration workspace into an authenticated multi-tenant system. A pilot subject is new and opaque; choosing a Classic demo person cannot claim that subject, its passkeys or its evidence.

Open **https://idgate-ng.vercel.app/#/identity** after this release is published. Classic also links here from its welcome screen and Settings → Identity assurance.

## Implemented controls

- Real WebAuthn registration/sign-in with discoverable passkeys, mandatory user verification, exact relying-party/origin checks, single-use server challenges, signature verification and counter checks. Face ID/fingerprint/device PIN unlocks the authenticator locally; IDGate never receives that biometric.
- Independent PostgreSQL records, random subject IDs, hashed session/challenge secrets, Secure/HttpOnly/SameSite cookies, CSRF/origin protection and bounded durable rate limits. Sessions expire after 30 minutes idle or 12 hours absolute; sensitive changes need a passkey check within five minutes.
- Passkey addition/removal (the last key cannot be removed), sign-out/all-session revocation, activity history and one-time recovery codes. Recovery has a 24-hour restricted waiting period, can be cancelled by a signed-in holder, revokes old keys/sessions and invalidates previous identity evidence.
- Twilio Verify adapter: explicit consent, country-prefix allowlist, masked evidence, five attempts, five-minute expiry, resend cooldown and subject/phone/global limits. No phone number or OTP is stored in shared state. SMS establishes phone control only.
- Veriff hosted document/selfie adapter: server-created session, explicit consent, HMAC-authenticated responses, integration/session/subject binding, hosted-origin allowlist and server-to-server decisions. Test results never become verified legal identity. No ID photos or biometric templates are stored by IDGate.
- Separate phone, authenticator, identity-proofing and organization-authority states. A passkey or selfie cannot grant company authority. Organization verification remains unavailable until an independent registry/administrator-verification process is integrated.

SMS and remote proofing stay unavailable without configured provider credentials. No paid provider was purchased, no SMS was sent and no real biometric/identity document was collected during development. Provider tests use isolated responses.

## Research basis

Read [the full research](IDENTITY-RESEARCH.md) for Australia myID/RAM, UAE PASS, InstaPay, NIST, vendor comparison and threats. The pattern is **verified person → independently verified organization → bounded, revocable role**. This release implements the separate person/security foundation. It does not claim government accreditation or NIST assurance-level certification.

## Configuration

Never put secrets in VITE variables, source control, shared state or browser storage. Preserve existing Neon/project configuration.

| Variable | Purpose |
| --- | --- |
| VITE_IDENTITY_ASSURANCE_ENABLED | Set false to hide the pilot and restore the prior Classic entry/settings experience. |
| IDGATE_IDENTITY_ENABLED | Must equal true; otherwise the API returns 404 before database work. |
| IDGATE_IDENTITY_ORIGIN | Exact HTTPS origin, no path/trailing slash. Must match browser and WebAuthn relying-party domain. Loopback HTTP is for local tests only. |
| IDGATE_IDENTITY_DATABASE_URL | Optional dedicated Neon connection. Otherwise the existing IDGATE_STATE_DATABASE_URL hosts separate additive tables. |
| IDGATE_TWILIO_ACCOUNT_SID / IDGATE_TWILIO_AUTH_TOKEN / IDGATE_TWILIO_VERIFY_SID | Contracted Verify credentials. |
| IDGATE_IDENTITY_PROVIDER_PEPPER | At least 32 random characters; HMAC key for phone-number rate-limit keys. |
| IDGATE_SMS_ALLOWED_PREFIXES | Explicit E.164 prefixes, e.g. +20. Configure provider delivery permissions, fraud protection and billing limits too. |
| IDGATE_VERIFF_API_ORIGIN | Exact HTTPS API origin from the contracted integration. |
| IDGATE_VERIFF_HOSTED_ORIGIN | Exact HTTPS hosted capture origin. |
| VITE_IDENTITY_PROOF_ORIGIN | Same hosted origin for the browser allowlist; public configuration only. |
| IDGATE_VERIFF_API_KEY / IDGATE_VERIFF_SHARED_SECRET / IDGATE_VERIFF_INTEGRATION_ID | Server credentials and exact integration ID. |
| IDGATE_VERIFF_WORKFLOW | Must equal document-selfie-liveness-reviewed only after validating the contracted integration's document authenticity, face match, PAD and injection defenses. Presence-only/document-only is insufficient. |
| IDGATE_VERIFF_MODE | test or live, persisted per evidence record. Test-origin evidence stays test after configuration changes. |
| IDGATE_IDENTITY_LIVE_PROOFING_APPROVED | Live additionally requires true after commercial/legal/vendor review and real-device acceptance. An operational gate, not regulatory approval. |

Changing the hostname changes passkey scope. Keep the production origin stable; preview passkeys cannot sign in to production. Provider return URLs never grant evidence. Unknown/unreachable providers fail closed. No public webhook is accepted; refresh retrieves the authoritative decision.

## Retention and recovery

Stored evidence includes references, status, consent-version activity, dates, mode/integration provenance and a masked phone suffix. Provider-returned names, document numbers, birth dates, raw images and templates are not retained. Provider-side capture/retention still require an agreement and clear user notice before activation.

Phone control is reviewed after 30 days; document proof after at most 180 days or document expiry. These are pilot policy choices, not claims about law. Refreshing the same decision does not renew its date. Recovery changes an assurance generation so in-flight/retained evidence cannot re-establish proof.

“Forget evidence” removes IDGate references only. Provider deletion is a separate contracted, asynchronous capability. Full account erasure, assisted recovery, notifications, legal holds and scheduled retention need an operator workflow before customer onboarding.

The server activity history is **not an externally anchored immutable ledger**. Pilot global caps contain abuse; production needs tenant quotas, alerting and availability safeguards against quota exhaustion.

Transient cleanup runs at most once per ten minutes and removes at most 100 expired sessions, challenges and rate-limit rows per table. It deliberately preserves security activity; an explicit audit/identity-record retention schedule remains a production prerequisite.

## Hossam's acceptance walkthrough

1. Open the link in Safari on iPhone or Chrome on Android. Use a disposable pilot name. Do not upload real documents before provider approval/configuration.
2. Create a passkey. Confirm authenticator protection is separate from phone/document/organization checks.
3. Sign out and back in. Try a second browser/device using a synced passkey or security key where supported.
4. Add another passkey and remove the spare. Confirm the last working key cannot be removed.
5. Create recovery codes and keep the downloaded file private. A new set invalidates the old set.
6. Check activity and sign out all sessions. Another browser must lose access on its next request.
7. Use recovery only on a disposable account. It waits 24 hours; normal sign-in can cancel it. Completion removes old keys/codes and requires fresh identity proofing.
8. Confirm unavailable providers show no fake SMS/face success. With contracted sandbox providers, test wrong codes, expiry, cancellation, failure/retry and return without approval.

Do not include recovery codes, OTPs or real documents in screenshots. See [rollback](IDENTITY-ROLLBACK.md).

## Before customer production

1. Replace the broad shared-workspace API with authenticated subject/tenant-scoped endpoints. Enforce every grant, message, file, mandate, delegation limit and payment-like action on the server. Client state cannot remain the authority.
2. Independently validate organizations and initial administrators. Bind verified people through authorized invitations, never by email/phone resemblance or client-selected demo IDs. Make grant/limit consumption atomic and revocation immediate.
3. Complete Egypt privacy/regulatory review, processor agreements, biometric lawful basis/consent, residency/transfers, retention/deletion, assisted proofing and appeals. UAE PASS/Australian federation need their own onboarding.
4. Contract and benchmark the exact provider workflow on required Egyptian documents, devices and demographics. Test replay, deepfake/injection, forgery and false rejection. A vendor logo alone is not accuracy evidence.
5. Add independent penetration testing, recovery notifications/operator approvals, incident procedures, monitored budgets, encrypted backup/restore drills, key rotation and tamper-evident audit retention.

The appropriate claim today is “a tested verification pilot with explicit evidence and controls,” not “foolproof” or “government verified.”
