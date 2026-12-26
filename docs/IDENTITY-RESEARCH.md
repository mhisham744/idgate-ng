# IDGate identity assurance research and design

This report separates evidence obtained from official sources from recommendations for IDGate. It is a design and procurement basis, not a certification, legal opinion, or claim that IDGate is connected to a government identity system. All references below were fetched during this review; government, standards-body and provider documentation are preferred over marketing articles. Product documentation can change, so production integration must pin and recheck its contract and supported API version.

## Executive recommendation

Build **one accountable person with multiple revocable organizational roles**, protected by passkeys and server-enforced authorization. Prove the person through an approved government identity provider where available, or a contracted document-plus-selfie verification workflow with independently evaluated liveness and attack detection. Treat phone verification as evidence of control of a phone number, not proof of a legal identity. Verify the organization and the administrator's right to represent it separately.

Facial checks are useful for initial remote identity proofing and selected high-risk events. They are not a replacement for cryptographic authentication, account recovery, organizational authority checks or secure storage. No combination is foolproof; the credible customer promise is explicit evidence, enforceable controls, measurable failure rates and a response process.

For this reversible release, provider integrations should remain unavailable until correctly configured and contracted. A real passkey protecting an unverified account is valuable, but does not make that person verified. Test-provider results must always remain visibly test results. The current shared demonstration workspace is not suitable for storing identity documents, raw selfies, biometric templates, provider secrets or real multi-tenant identity records.

## 1. What the national systems actually establish

| System | What it establishes | Important limitation | Lesson for IDGate |
| --- | --- | --- | --- |
| Australia's **myID** | A personal Digital ID with Basic, Standard or Strong identity strength; details are checked against government records. Strong adds a photo comparison to an authoritative document image and a live capture check. | Basic details are not equivalent to Strong proofing; service access depends on required identity strength. | Expose the evidence and strength required for an action, not a universal green tick. |
| Australia's **Relationship Authorisation Manager (RAM)** | A separately managed relationship between a person's Digital ID and a business, with roles and access to particular services. | Knowing a person's identity does not establish that they can act for a business. | Keep human identity, organizational membership and delegated power separate. |
| **UAE PASS** | A national identity/signature integration, with distinct account assurance and signing levels; applications consume authenticated identity attributes through its integration. | Mobile/email-only SOP1 is explicitly unverified. Production access and facial transaction confirmation require onboarding/approval. | Federate with the actual provider when eligible; do not imitate its badge or claim equivalent legal status. |
| Egypt's **InstaPay** | A payment app linked to an existing bank customer, bank-registered mobile number and bank-controlled authentication/transaction authorization. | It is not a general identity-provider API for arbitrary websites. | Borrow layered verification and transaction authorization, not the appearance of an activation SMS. |

### Australia: myID and RAM

The official myID setup guide describes a personal Digital ID usable for personal or business purposes, with three strengths. Standard requires verification of multiple eligible Australian documents; Strong also requires a one-off photo check against an Australian passport or, for an eligible path, Western Australian licence. The dedicated verification guide says the photo check tests a real person, the right person and real-time presence, and that the photo is deleted after that process. [A1][A2]

RAM is the more direct precedent for IDGate's virtual accounts. A principal authority establishes the business relationship; authorized administrators can then give people bounded access. The online principal-authority path checks Strong identity and an eligible association in the Australian Business Register. RAM's create-authorisation flow explicitly distinguishes personal identity strength, representative type, administrator powers and permitted services. Authorizations can be changed or removed. [A3][A4][A5]

A virtual IDGate account should therefore mean “this verified person may perform these actions for this organization until this time,” not “this role name is a new independently verified human.” An entity class such as Com. Admin. is an authorization category; it is not evidence of legal identity or proof that the organization exists.

The Digital ID Act 2024 establishes an accreditation regime, accessibility obligations and additional privacy safeguards. Its provisions include restrictions on biometric information and restricted attributes, and prohibit falsely claiming accreditation or approval. Those statutory duties have defined scopes; IDGate should use them as design guidance without claiming to be accredited or automatically subject to every provision. [A6]

### UAE PASS

The official account-types guide labels SOP1 as **unverified** even though email and mobile have been verified with OTP. It distinguishes Advanced and Qualified accounts and their signing capabilities. That page is part of the staging guide and contains historical SmartPass/Dubai ID paths; do not assume every described enrollment route is currently available for every production user. The actual production integration and returned assurance claims must govern policy. [U1][U2]

UAE PASS also documents corporate linking: verified local accounts must not be linked to unverified UAE PASS accounts, and unverified or duplicated attributes must not be used for linking. Its UUID can map to authorized corporate profiles. Email or a typed Emirates ID alone is consequently a poor linking key. [U3]

The published provider process includes initiation, development, assessment and production credentials, followed by a production assessment. The facial biometric transaction-confirmation feature explicitly requires special approval and UAE PASS authentication before use. Its security guidance still leaves application/API access control, token validation, session security, privacy and monitoring with the service provider. Government identity login does not secure the rest of the application automatically. [U4][U5][U6][U7]

**Decision:** UAE PASS is a future federation option for an eligible UAE customer/use case. A mock UAE PASS button, staging credentials or a locally drawn QR code must never confer live assurance or qualified-signature status.

**Further viewing:** [UAE PASS YouTube channel](https://www.youtube.com/@UAE_PASS).

### Egypt and the InstaPay activation SMS

The official InstaPay FAQ is unusually useful here. It says the **registration SMS must be sent from the same mobile number registered at the bank**. It also refers to the Egyptian SIM being present for use abroad, correct card number and card PIN during linking, and a bank-held IPN PIN for transaction authorization. Received OTP is also used in specified recovery/unblock flows. This is more than receiving a unique text message. [E1]

Its terms describe InstaPay as an EBC-operated payment service authorized by the Central Bank of Egypt/IPN, and distinguish the front-end provider from the issuer bank responsible for sensitive credentials and authentication/authorization. IDGate cannot inherit that bank-held customer verification or regulatory status by using a similar screen. It should never ask for bank card PINs to imitate the flow. [E2]

**Decision:** web SMS OTP can verify number control. It cannot establish that the active browser owns a particular physical SIM, that the number belongs to the claimed legal person, or that a bank has verified them. Native SIM-origin checks require an appropriately supported telecom/native integration. Carrier silent authentication and device attestation are separate capabilities requiring separate evaluation and contracts.

## 2. Verification, authentication and authority are separate

Use independent records and states, not a single additive “trust score”:

| Layer | Question answered | Suitable evidence | Evidence that is insufficient |
| --- | --- | --- | --- |
| Contact control | Can this applicant receive a challenge on this number/address now? | Server-checked short-lived phone/email challenge | A typed number; an SMS screenshot; client-set `verified` |
| Identity proofing | Is the applicant the rightful owner of a supported legal identity? | Trusted identity-provider assertion or verified document plus controlled person comparison | Email, OTP, profile photo, document OCR or a national-ID format check alone |
| Authentication | Is this session controlled by an authenticator bound to this account? | Server-verified WebAuthn assertion with appropriate user verification | “Use Face ID” animation; browser-local boolean |
| Organization verification | Does this organization exist and is the initial administrator entitled to represent it? | Registry/authoritative evidence and a controlled administrator onboarding process | Organization name, domain ownership alone or a self-selected administrator class |
| Delegated authority | May this person perform this action for this organization now? | Active approved link/grant, scope, expiry, limits and revocation state | A verified personal identity without a grant |
| Transaction consent | Did the person approve this specific material action? | Fresh step-up bound to action details and an authorization decision | A reusable login token or possession of an old QR code |

NIST treats Identity Assurance Level, Authentication Assurance Level and Federation Assurance Level as different matters. Use its requirements as an engineering target, but do not label IDGate “IAL2 compliant” or “AAL2 certified” based on one SDK or a successful passkey test. Complete process, privacy, operational and technical requirements must be assessed. NIST SP 800-63 revision 4 is the reference used here. [N1][N2][N3]

## 3. SMS, device binding and facial checks

### SMS: useful, bounded evidence

NIST categorizes PSTN out-of-band authentication as restricted and calls for consideration of SIM changes, number porting, device swaps and other abnormal behavior. Manually entered OTP is vulnerable to real-time phishing. Phone numbers can also be reassigned. [N2]

Use SMS for phone verification and notifications, with server-side expiry, attempt limits, resend cooldown, per-account/number/IP spend limits, enumeration-resistant responses and replay prevention. Never return or log OTP values. Bind the challenge to the requesting account, normalized number and purpose. Changing the number invalidates its prior verification. A successful phone challenge must not set legal identity proofing to approved. Provider delivery status is not a successful challenge response. Twilio's documentation is useful implementation guidance, but its general marketing language does not change NIST's assurance distinctions. [P1]

SMS-only recovery should not silently defeat a passkey-protected, proofed account. For high-risk recovery, require stronger evidence, notifications to old channels, delay where appropriate, session revocation and review.

### Passkeys and local device biometrics

A passkey is a public-key credential scoped to a relying party. The server verifies the challenge, origin, relying-party identifier, credential ownership, signature and required user-verification flag. Face ID, fingerprint or device PIN can unlock the authenticator locally. IDGate normally receives a signed assertion, not the face or fingerprint. The UV flag does not tell IDGate that specifically facial recognition was used. [N2][W1][W2]

A synced passkey is not necessarily bound to one physical phone: credential-provider account security and recovery matter. A non-exportable hardware/device-bound credential may be required for the highest-risk roles. Do not advertise a synced credential as proof that one particular device is present. Native attestation can add device-integrity signals but is not identity proofing.

Passkey registration proves continuity only if binding it to an existing identity/account is itself controlled. Letting anyone enroll the first passkey against a public person ID creates an account-takeover path. Initial enrollment needs a new isolated subject or a strongly authenticated/authorized invitation/linking process. Subsequent additions/removals need fresh authentication, notification and recovery safeguards.

### Remote facial verification

Remote proofing should perform **1:1 comparison** between the applicant and the trusted identity evidence, plus liveness/presentation-attack detection and injection-attack controls. Merely detecting a face, asking the applicant to blink or comparing against their uploaded avatar proves neither identity nor trustworthy liveness. Avoid a face-search directory or indiscriminate 1:N identification.

NIST 63A-4 calls for explicit informed biometric consent, documented retention/deletion policies, independent testing, demographic performance assessment, and PAD for remote biometric comparison. It distinguishes presentation attacks such as a mask or replay displayed to the camera from injection of synthetic/manipulated media into the capture pipeline. Its published proofing thresholds include a 1:10,000 or better false-match rate and 1:100 or better false-non-match rate for 1:1 comparisons, and a PAD IAPAR below 0.07. These are requirements to interpret within the full standard, not evidence that a chosen product meets them. [N1]

For authentication, NIST requires biometrics to be used with a physical authenticator and always offers a non-biometric alternative; face authentication requires PAD. Prefer routine local biometric/passkey unlock. Reserve centralized facial re-checks for appropriately justified proofing/recovery/step-up scenarios. [N2]

Procurement must obtain independent lab reports for the **exact product/version/configuration**; target-document coverage; testing across Egyptian/Arabic users, skin tones and relevant ages; common iPhone/Android models; weak connectivity and poor lighting; false rejection/appeal rates; masks, screen replays, injection and deepfake attacks. A vendor's general ISO/SOC certificate is not proof of a particular face matcher or document's accuracy.

## 4. Provider evaluation and integration decision

| Candidate | Primary-source finding | Decision / unresolved work |
| --- | --- | --- |
| Veriff | Documents a hosted document-plus-selfie flow, native/web SDKs, session-bound decisions and HMAC-authenticated communication. Separate presence-only products also exist. [P2][P3][P4][P5] | Reasonable adapter candidate. Confirm Egypt/UAE business eligibility, exact document support, configured proofing/PAD workflow, biometric terms, locations, retention, unit cost and reseller/business model before activation. An `approved` result must be interpreted in the context of that configured workflow. |
| Entrust / formerly Onfido | Official developer portal distinguishes document reports, facial similarity, liveness, authentication, eID and data deletion. [P6] | Obtain a competing written proposal and run the same local benchmark. Do not infer Egyptian national-ID acceptance, residency, price or certification from the product menu. |
| Sumsub | Official webhook documentation supports HTTPS, signatures, retries and explicit test-event markers. [P7] | Viable procurement comparison. Signature validation must be mandatory for IDGate even if provider documentation presents it as optional. Workflow/country/retention evidence still required. |
| Stripe Identity | Official use-case page lists merchant/business locations; Egypt and UAE are absent. It prohibits resale as an independent ID-verification service and certain other uses. [P8] | Do not select by API convenience. Whether IDGate's customer model is permitted needs written confirmation, even if documents from many countries can be checked. Document-country coverage does not imply merchant eligibility. |
| UAE PASS | Government federation with assessment and production approval; facial transaction confirmation has special approval. [U4][U5][U6] | Add only through the actual approved integration. Do not use it as a generic substitute for an Egypt-wide proofing provider. |

For the Veriff adapter, use its hosted capture flow so raw documents/selfies go to the contracted processor instead of the shared workspace. Create sessions server-side, associate their opaque IDs with an authenticated subject, validate the raw response/webhook signature and integration identifier, enforce idempotency, and reject unknown/stale sessions. A return URL means “the user returned,” not “verification succeeded.” HMAC authenticity does not establish freshness by itself; persist session state, event/attempt ordering and consumption. [P2][P3][P4]

Veriff's session deletion endpoint is **not enabled by default**, has documented state restrictions and rate limits, and describes eventual deletion after acceptance. Therefore a local delete/revoke action must not claim the provider has already erased biometric data. Configure deletion access and an operational request/retry/reconciliation process before launch. Its privacy notice distinguishes provider/customer controller and processor responsibilities and describes additional processing purposes; the signed agreement must settle the actual scope. [P9][P10]

The enablement gate should require a declared test/live environment and an acknowledged, contracted identity-proofing workflow. Absent secrets/configuration means **unavailable**, not simulated success. A configured test provider still yields **test evidence**. Presence-only success, a document-only workflow or an unverified federation account must not silently be upgraded to document-plus-person assurance.

## 5. Recommended system architecture

1. **Person/account service:** stable opaque subject ID, contact evidence and lifecycle state. Avoid national ID, mobile number or email as a globally reusable database key or public identifier.
2. **Authenticator/session service:** passkeys, challenge lifecycle, cookie-bound server sessions, device/credential management, step-up and recovery. Keep private keys on authenticators; store credential public keys and minimal metadata. Use Secure/HttpOnly cookies, suitable SameSite and CSRF/origin protection.
3. **Proofing service:** provider sessions, versioned consent, authoritative decision references, method/environment, evidence time, expiry/review date, appeal and revocation. No browser-controlled approval state.
4. **Organization authority service:** separately verify organization and root administrator; issue explicit grants with person, organization/entity, role, scope, validity, amount/use limits, grantor and reason. Recipients accept links; delegation cannot exceed the grantor's authority.
5. **Policy enforcement:** every API action checks the authenticated subject, active account, tenant, grant state, required proofing and session strength. Critical limit consumption is atomic. Client-side UI hiding is only a convenience.
6. **Audit/recovery operations:** minimized security events, reliable provider retry/reconciliation, operator access controls, retention/deletion, incident handling and tested restoration. Log both the human actor and represented virtual account/grant.

Keep identity/security records out of the existing broad shared-state snapshot and browser local storage. Do not copy proofing secrets or biometric evidence into Note Store, message attachments, JSON export, QR content, analytics or general error logs. Use scoped server authorization on every read as well as every mutation.

Verification state should distinguish `not_started`, `pending`, `approved`, `needs_review`, `rejected`, `expired` and `revoked`, together with provider/method/environment. A revocation or changed/expired authority must take effect on the next protected operation, including already-open sessions. An old success webhook must not restore a revoked grant or overwrite a newer proofing decision.

For sensitive actions, bind step-up to the specific action and material fields—organization, recipient, permission, amount, expiry—rather than setting a reusable browser flag. Explain to the person **who they are acting as** and what they are approving.

The present classic app can host a reversible verification pilot, but protecting one new endpoint does not retrofit every legacy API into an authenticated multi-tenant system. Before commercial use, migrate the application's shared data/authorization model behind the same server trust boundary and complete an independent review.

## 6. Threat and acceptance matrix

| Threat | Required defense | Demonstrable acceptance evidence |
| --- | --- | --- |
| Attacker claims an existing person's public ID | Controlled initial binding; invitations/proofing for legacy links | A new browser cannot enroll a passkey or obtain evidence for an arbitrary existing subject. |
| Phishing / OTP relay | Origin-bound passkeys; restricted OTP use | Wrong origin/RP ID, UV missing and replayed assertions fail server-side. |
| SIM swap or recycled number | Number-change invalidation, cooldown/risk review, stronger recovery | SMS success alone cannot recover or approve a proofed high-risk identity. |
| Selfie replay, masks, deepfake or injected video | Evaluated provider capture/PAD/injection controls; non-biometric review | Lab evidence plus representative controlled attack tests; failure/appeal process. |
| Forged or replayed provider response | HMAC/token validation, session/subject/environment binding, monotonic state | Bad signature, modified raw body, wrong integration, duplicate/stale callback and another user's session are rejected or safely idempotent. |
| Client changes its badge/profile | Server-only evidence and policy | Editing local storage or API payloads cannot produce a live approved record. |
| Rogue organization administrator | Independent organization/root authority proof; bounded grants | Unverified/self-appointed admin cannot onboard the organization or exceed grantor scope. |
| Tenant/account confusion | Server-enforced actor and tenant scoping | Cross-account reads/writes, file access and link changes fail with no data leakage. |
| Expired/deleted/revoked authority | Current server evaluation; atomic use/limit counters | Existing sessions lose protected access immediately; concurrent calls cannot overspend uses/limits. |
| Recovery social engineering | Strong recovery, dual control where warranted, notices and delay | Recovery cannot bypass assurance; old sessions/credentials are revoked as policy requires. |
| Provider outage or delayed events | Fail closed, retry/reconciliation, explicit pending status | Network error/timeout never produces “verified”; duplicate retries do not double-charge or cross-link. |
| Sensitive data retention/exposure | Minimized records, encrypted scoped storage, deletion workflow | No raw biometrics/secrets in snapshots/logs; provider deletion remains pending until confirmed. |
| Deployment rollback | Additive data, isolated feature switch, release checkpoint | Turning feature off preserves records and never relaxes an already-required production identity policy silently. |

Use OWASP ASVS 5.0 as a versioned application-security acceptance baseline, with a documented target appropriate to the risks. The browser suite is necessary but does not replace penetration testing, provider assurance, legal review or fraud operations. [S1]

## 7. Privacy, accessibility and jurisdiction

**Egypt:** the official Personal Data Protection Center's own public information identifies Personal Data Protection Law **151 of 2020** and issuance of its Executive Regulations. Its portal presents licensing/permit and DPO functions. Before collecting real biometrics, Egyptian counsel and the provider must settle applicable sensitive-data permissions, legal basis, notices, processor/controller roles, cross-border transfers, DPO/license duties, retention and incident response. This review did not validate every implementing provision or deadline, so none is asserted here. InstaPay's CBE status cannot be borrowed by IDGate. [E2][E3]

**UAE:** the official government summary describes Federal Decree-Law 45 of 2021, consent and exceptions, data subject rights and cross-border controls. It also notes separate legal regimes such as DIFC and electronic trust-service licensing. Hosting or using UAE PASS does not itself settle compliance for each customer, free zone or industry. [U8]

**Australia:** borrowing RAM's role model does not make IDGate part of the Australian Government Digital ID System. Accreditation and system participation are actual approval statuses. Apply privacy/accessibility principles, but verify the relevant statutory scope and agreements before entering that ecosystem. [A6]

Give people a meaningful non-biometric/help path, not a decorative “contact support” dead end. Test camera denial, screen-reader/keyboard use, Arabic/RTL and transliterated names, single-name identities, damaged/unsupported documents, low vision, disability, lower-quality cameras, poor networks and lost phones. Do not treat match failures as proof of fraud. Provide a trained review/appeal route and explain its expected completion time.

Consent must state the provider, purpose, data collected, retention/deletion and alternatives before capture; record the notice version and decision. Identity-proofing data must not become targeting attributes for Marketing or directory discovery. Collect only the claims the business process requires; often a verified-over-age threshold or provider reference is preferable to retaining full birth date or document number.

## 8. What customers should be shown

A persuasive pilot demonstrates an auditable claim: **“This person authenticated using a registered passkey; this provider checked their identity using this method at this time; this organization authorized this account for these actions until this date.”** Show which parts are live, test, pending, expired or unavailable.

Before selling a production identity product, prepare: the threat model and data-flow map; exact provider workflow/contract and country coverage; independent biometric and application-security assessments; authorization and recovery tests; a restore drill; incident and fraud escalation ownership; deletion and appeal evidence; and measured completion, false-rejection, recovery and revocation performance.

Do not promise “foolproof,” “government approved,” “bank grade,” “NIST certified” or legally qualified digital signatures without the corresponding evidence and authorization. The defensible advantage is accountable virtual representation with evidence that customers can inspect and policies the server actually enforces.

## Primary references and retrieval limits

- [A1] [myID — How to set up myID](https://www.myid.gov.au/how-set-myid).
- [A2] [myID — Verifying your ID](https://www.myid.gov.au/verifying-your-id-in-myid).
- [A3] [RAM — Overview](https://info.authorisationmanager.gov.au/).
- [A4] [RAM — Link your business online](https://info.authorisationmanager.gov.au/link-to-a-business-in-ram/set-up-a-business-in-ram/link-your-business-online).
- [A5] [RAM — Create an authorisation](https://info.authorisationmanager.gov.au/manage-authorisations/create-an-authorisation).
- [A6] [Digital ID Act 2024, Australian Federal Register of Legislation](https://www.legislation.gov.au/C2024A00025/latest/text); the register's linked consolidated full text was also fetched.
- [U1] [UAE PASS overview](https://docs.uaepass.ae/overview.md).
- [U2] [UAE PASS staging account types](https://docs.uaepass.ae/quick-start-guide-uae-pass-staging-environment/user-account-types.md).
- [U3] [UAE PASS corporate account linking](https://docs.uaepass.ae/feature-guides/authentication/user-linking/corporate-account.md).
- [U4] [UAE PASS onboarding process](https://docs.uaepass.ae/getting-onboarded-with-uae-pass/onboarding-process-for-uae-pass-service-providers.md), [assessment](https://docs.uaepass.ae/getting-onboarded-with-uae-pass/onboarding-process-for-uae-pass-service-providers/assessment-phase.md) and [go-live](https://docs.uaepass.ae/getting-onboarded-with-uae-pass/onboarding-process-for-uae-pass-service-providers/go-live-phase.md).
- [U5] [UAE PASS facial biometric transaction confirmation](https://docs.uaepass.ae/facial-biometric-transactions-confirmation.md).
- [U6] [UAE PASS facial-confirmation prerequisites](https://docs.uaepass.ae/facial-biometric-transactions-confirmation/pre-requisites.md).
- [U7] [UAE PASS security guidelines](https://docs.uaepass.ae/security-guidelines.md).
- [U8] [UAE Government — Data protection laws](https://u.ae/en/about-the-uae/digital-uae/data/data-protection-laws).
- [E1] [InstaPay official FAQ](https://www.instapay.eg/?page_id=348&lang=en).
- [E2] [InstaPay terms and conditions](https://www.instapay.eg/?page_id=225).
- [E3] [Egypt Personal Data Protection Center](https://pdpc.gov.eg/about); the SPA's [official English about-page content](https://pdpc.gov.eg/assets/i18n/about/en.json) and [services labels](https://pdpc.gov.eg/assets/i18n/services/en.json) were fetched directly to read the rendered content.
- [N1] [NIST SP 800-63A-4 — Identity Proofing and Enrollment](https://pages.nist.gov/800-63-4/sp800-63a.html).
- [N2] [NIST SP 800-63B-4 — Authentication and Authenticator Management](https://pages.nist.gov/800-63-4/sp800-63b.html).
- [N3] [NIST SP 800-63C-4 — Federation and Assertions](https://pages.nist.gov/800-63-4/sp800-63c.html).
- [W1] [W3C Web Authentication Level 3](https://www.w3.org/TR/webauthn-3/).
- [W2] [FIDO Alliance — Passkeys](https://fidoalliance.org/passkeys/).
- [P1] [Twilio Verify — verification/authentication best practices](https://www.twilio.com/docs/verify/developer-best-practices).
- [P2] [Veriff — Document + Selfie IDV](https://devdocs.veriff.com/docs/document-selfie-idv.md).
- [P3] [Veriff — HMAC authentication and endpoint security](https://devdocs.veriff.com/docs/hmac-authentication-and-endpoint-security.md).
- [P4] [Veriff — Decision webhook](https://devdocs.veriff.com/docs/decision-webhook) and [create session](https://devdocs.veriff.com/apidocs/v1sessions.md).
- [P5] [Veriff — Presence Verification](https://devdocs.veriff.com/docs/presence-verification.md).
- [P6] [Entrust identity verification developer guides](https://documentation.onfido.com/guide/).
- [P7] [Sumsub webhook manager](https://docs.sumsub.com/docs/webhook-manager).
- [P8] [Stripe Identity — supported use cases and locations](https://docs.stripe.com/identity/use-cases.md).
- [P9] [Veriff — Delete session](https://devdocs.veriff.com/apidocs/v1sessionsid-3.md).
- [P10] [Veriff privacy notice](https://www.veriff.com/privacy-notice).
- [S1] [OWASP Application Security Verification Standard](https://owasp.org/www-project-application-security-verification-standard/).

Retrieval limits: the Australian Digital ID portal returned transport errors and the attempted OAIC/ACCC pages returned access errors, so this report uses the successful official myID/RAM and Federal Register sources instead. The UAE PASS landing page was a script-only shell; its official integration documentation supplied the substantive evidence. Failed/empty search-engine pages were not used as evidence. Egyptian implementing-law detail, provider commercial eligibility, exact regional hosting, costs and independent certification reports remain items to verify in the commercial/legal process, not assumptions.
