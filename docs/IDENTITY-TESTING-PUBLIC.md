# Hossam’s testing guide

Start with the [Identity Assurance pilot](https://idgate-ng.vercel.app/#/identity). This walkthrough covers the separate security account introduced in v1.13.0. Creating a pilot account does not link it to a Classic demo person or authorize an organization role.

## Before you start

Use **Safari on iPhone** and **Chrome on Android**, preferably current versions, and open the link directly in the browser. Enable the phone’s screen lock and a password manager that supports passkeys. Your phone may offer Face ID, fingerprint or its screen-lock PIN; all can authorize the local passkey operation. IDGate receives a signed response, not your biometric image.

Use a disposable display name for testing. Keep access to your password manager and any spare authenticator. Test the ordinary sign-in and security steps first; the optional recovery exercise has a real **24-hour waiting period**.

| Capability | What you can test now | Expected state |
| --- | --- | --- |
| Passkey sign-in | Create an account, sign in, manage keys and sessions | Available |
| Phone verification | Read the explanation and availability status | Not connected; no SMS is sent |
| Document and facial verification | Read the explanation and availability status | Not connected; no document or selfie capture |
| Organization authority | Read the explanation and availability status | Not connected; no organization authority granted |

The SMS and document/selfie integrations are implemented, but providers have not been configured. Unavailable verification is an expected result. Do not put real identity documents, selfies, recovery codes or OTPs into Classic messages, notes or screenshots.

## 1. Create your pilot account

1. Open the pilot and enter a test **Display name**. This is a label, not verified legal identity.
2. Select **Create with a passkey** and follow the phone’s password-manager prompt.
3. Confirm that you are signed in and can open **Verification**, **Security** and **Activity**.
4. Confirm that phone, identity and organization checks remain unverified or not connected. A successful passkey must not change those independent states.

**Expected:** a real passkey protects the new security account. If you cancel the device prompt, the page explains the cancellation and allows another attempt without displaying a successful verification.

## 2. Sign out and return

1. Open **Security** and select **Sign out**.
2. Select **Sign in with a passkey**, approve the device prompt and confirm that the same account returns.
3. Where your password manager supports it, try the same account on another browser or device using its synced passkey or the browser’s cross-device sign-in option.

**Expected:** no new display name is required for sign-in. Cross-device availability depends on your password manager, device and browser; a passkey stored only on one authenticator will not automatically appear everywhere. Use the same public pilot link throughout.

## 3. Check passkey management

1. Open **Security → Your passkeys** and select **Add another passkey**. Use a different supported authenticator or password manager if your current one already holds this account’s passkey.
2. If the page asks for recent authentication, select **Confirm it’s me**, approve the passkey prompt and retry the change.
3. Once two working passkeys are listed, remove the spare using the page’s confirmation. Keep your working sign-in key.
4. Confirm that the last remaining passkey cannot be removed through IDGate.

**Expected:** key changes require an authenticated session and a recent passkey check. Trying to register the same credential again produces an explanation rather than a duplicate.

## 4. Save recovery codes

1. In **Security**, select **Generate recovery codes**.
2. Use **Download** and keep the file somewhere private. Then select **I saved them · Hide**.
3. Confirm that the codes are no longer displayed after hiding or reloading the page.
4. If you choose **Replace recovery codes**, save the replacement file and discard the previous set securely; the old set stops working.

**Expected:** codes are shown only when generated and each code is single-use. Treat them as account access secrets. Do not attach the file to feedback or share a screenshot of it.

## 5. Review activity and revoke sessions

1. Open **Activity** and review the sign-in and security actions you just completed.
2. If you have the same account signed in on a second browser/device, leave it open.
3. In the first browser, select **Security → Sign out everywhere**.
4. Refresh or attempt a protected action in the other browser.

**Expected:** all sessions lose access on their next server request. A new passkey sign-in is needed. Activity is a server security history; it is not advertised as an independently certified or immutable ledger.

## 6. Check the phone experience

Repeat the basic walkthrough on both phones. Switch the pilot between English and Arabic, and between light and dark appearances. Check the following:

- Text, buttons, security controls and recovery-code content fit the screen without sideways scrolling.
- The on-screen keyboard does not prevent completing a form or seeing its error message.
- Cancelled passkey prompts and temporary network problems give a clear retry path.
- Returning to the page does not show hidden recovery codes.
- Provider and organization statuses remain clear in both languages.

Browser automation has checked narrow layouts, but your physical iPhone/Android results are part of acceptance testing.

## 7. Optional: exercise account recovery

**Use a disposable pilot account for this exercise. Completing recovery removes that account’s old passkeys, sessions, recovery codes and prior verification evidence.**

1. Save a recovery code, sign out, select **Lost access?**, enter the code and select **Start recovery**.
2. Confirm that the session is restricted and displays when recovery becomes available. It must not show you as identity-verified or allow normal protected account controls.
3. To cancel the exercise, sign in using your existing passkey and select **Security → Cancel a pending recovery**.
4. To complete it instead, wait the displayed 24-hour period, then use **Add replacement passkey**. The server enforces this wait; changing your phone’s clock must not bypass it.
5. After completion, confirm that only the replacement credential works and generate a new set of recovery codes. Any future identity proofing must be completed afresh.

This waiting period is an intentional recovery safeguard. You do not need to complete this optional exercise to review the other features.

## Send useful feedback

For each issue, note the phone model, operating-system/browser version, language, appearance, step you tried, expected outcome, actual result and approximate time with timezone. A screenshot of the visible error is helpful once account details and secrets are hidden.

Please never include recovery codes, OTPs, identity documents, private passkey material or the downloaded recovery file. Report provider unavailability as a problem only if the page incorrectly claims success or allows capture despite being not connected.

## What remains before customer production

This is a verification pilot. Customer rollout still requires authenticated tenant-scoped APIs across Classic, independent organization and administrator verification, contracted proofing/SMS providers, privacy and deletion arrangements, assisted recovery and appeals, physical-device acceptance, fraud operations and independent penetration testing. The research above explains these requirements and their rationale.
