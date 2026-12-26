import type { VercelRequest, VercelResponse } from '@vercel/node'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server'
import type { RegistrationResponseJSON, AuthenticationResponseJSON } from '@simplewebauthn/server'
import { neonQueryFromEnv, type Query } from '../server/database.js'
import { createIdentityStore, CEREMONY_MS, RECENT_MS, type IdentitySession, type IdentityStore } from '../server/identity-store.js'
import { IdentityError, type IdentityProviders, type IdentityProviderContext } from '../server/identity-types.js'
import type { IdentityStatus } from '../src/types/identityAssurance.js'
import { createIdentityProviders } from '../server/identity-providers.js'
export type IdentityHandlerOptions = { env?: NodeJS.ProcessEnv; getQuery?: () => Query | null; now?: () => number; providers?: IdentityProviders }
const iso = (value: number) => new Date(value).toISOString()
const safeEqual = (a: string, b: string) => { const aa = Buffer.from(a), bb = Buffer.from(b); return aa.length === bb.length && timingSafeEqual(aa, bb) }
const unavailableEvidence = () => ({ phone: { status: 'not_connected' as const }, proof: { status: 'not_connected' as const } })
const cookie = (req: VercelRequest, name: string) => {
  const value = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(name + '='))?.slice(name.length + 1)
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : ''
}
const cleanText = (value: unknown, fallback: string, max: number) => typeof value === 'string' ? Array.from(value.trim()).filter(c => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127).join('').slice(0, max) || fallback : fallback
/** No demo-person header, shared-world field or client verification flag is consulted. */
export function createIdentityHandler(options: IdentityHandlerOptions = {}) {
  const env = options.env ?? process.env
  const getQuery = options.getQuery ?? (() => neonQueryFromEnv({ ...env, IDGATE_STATE_DATABASE_URL: env.IDGATE_IDENTITY_DATABASE_URL || env.IDGATE_STATE_DATABASE_URL }))
  let store: IdentityStore | undefined, source: Query | undefined
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    if (env.IDGATE_IDENTITY_ENABLED !== 'true') return res.status(404).json({ error: 'identity-disabled', message: 'The identity pilot is disabled.' })
    const method = req.method ?? ''
    if (!['GET', 'POST'].includes(method)) { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'method-not-allowed' }) }
    let origin: URL
    try {
      origin = new URL(env.IDGATE_IDENTITY_ORIGIN ?? '')
      if (origin.origin !== env.IDGATE_IDENTITY_ORIGIN || origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname))) throw new Error()
    } catch { return res.status(503).json({ error: 'identity-not-configured', message: 'The identity service origin is not configured.' }) }
    if (method === 'POST' && req.headers.origin !== origin.origin || req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'origin-denied', message: 'Open the identity pilot from its configured address.' })
    const secure = origin.protocol === 'https:'
    const sessionName = secure ? '__Host-idgate-identity' : 'idgate-identity-local'
    const ceremonyName = secure ? '__Host-idgate-ceremony' : 'idgate-ceremony-local'
    const outgoingCookies: string[] = []
    const setCookie = (name: string, value: string, maxAge: number) => {
      outgoingCookies.push(name + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (secure ? '; Secure' : ''))
      res.setHeader('Set-Cookie', outgoingCookies)
    }
    try {
      const query = getQuery()
      if (!query) throw new IdentityError('identity-unavailable', 503, 'The identity database is not configured.')
      if (!store || source !== query) { store = createIdentityStore(query); source = query }
      await store.ready()
      const now = (options.now ?? Date.now)()
      const address = typeof req.headers['x-vercel-forwarded-for'] === 'string' ? req.headers['x-vercel-forwarded-for'].split(',')[0].trim() : req.socket?.remoteAddress ?? 'unknown'
      if (!await store.limit('global:' + method, method === 'GET' ? 5000 : 1000, 60 * 60 * 1000, now) || !await store.limit('ip:' + address + ':' + method, method === 'GET' ? 240 : 80, 15 * 60 * 1000, now)) {
        res.setHeader('Retry-After', '900'); throw new IdentityError('rate-limited', 429, 'Too many attempts. Please try again later.')
      }
      if (await store.limit('expiry-cleanup', 1, 10 * 60 * 1000, now)) await store.cleanup(now)
      const secret = cookie(req, sessionName)
      const session = secret ? await store.session(secret, now) : null
      if (secret && !session) setCookie(sessionName, '', 0)
      const ctx = (value: IdentitySession): IdentityProviderContext => ({ subjectId: value.subjectId, query, now, assuranceGeneration: value.assuranceGeneration, sessionHash: value.hash, recentAuth: value.mode === 'full' && now - value.authenticatedAt < RECENT_MS, audit: event => store!.audit(value.subjectId, event, now), limit: (key, max, period) => store!.limit('provider:' + key, max, period, now) })
      const status = async (): Promise<IdentityStatus> => ({
        enabled: true,
        capabilities: { passkeys: true, phone: options.providers?.capabilities.phone ?? false, proof: options.providers?.capabilities.proof ?? false },
        session: session ? { subjectId: session.subjectId, displayName: session.displayName, csrfToken: session.csrfToken, mode: session.mode, expiresAt: iso(session.expiresAt), recentAuth: session.mode === 'full' && now - session.authenticatedAt < RECENT_MS, ...(session.recoveryAvailableAt ? { recoveryAvailableAt: iso(session.recoveryAvailableAt) } : {}) } : null,
        credentials: session?.mode === 'full' ? (await store!.credentials(session.subjectId)).map(c => ({ id: c.id, label: c.label, createdAt: iso(c.createdAt), ...(c.lastUsedAt ? { lastUsedAt: iso(c.lastUsedAt) } : {}), backedUp: c.backedUp })) : [],
        evidence: { ...(session?.mode === 'full' && options.providers ? await options.providers.status(ctx(session)) : unavailableEvidence()), organization: { status: 'not_connected' } },
        audit: session?.mode === 'full' ? await store!.auditLog(session.subjectId) : [],
        recovery: { remaining: session?.mode === 'full' ? await store!.recoveryRemaining(session.subjectId) : 0 },
      })
      if (method === 'GET') return res.status(200).json(await status())
      const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})
      if (Buffer.byteLength(raw) > 64 * 1024) throw new IdentityError('body-too-large', 413)
      let body: Record<string, unknown>
      try { body = JSON.parse(raw) } catch { throw new IdentityError('invalid-body') }
      if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.action !== 'string') throw new IdentityError('invalid-body')
      const action = body.action
      const anonymous = ['register-options', 'register-finish', 'login-options', 'login-finish', 'recovery-start'].includes(action)
      if (session) {
        const csrf = req.headers['x-idgate-csrf']
        if (typeof csrf !== 'string' || !safeEqual(csrf, session.csrfToken)) throw new IdentityError('csrf-denied', 403, 'Refresh the identity screen and try again.')
      } else if (!anonymous) throw new IdentityError('session-required', 401, 'Sign in with your passkey to continue.')
      if (session?.mode === 'recovery' && !['credential-options', 'credential-finish', 'logout'].includes(action)) throw new IdentityError('recovery-restricted', 403, 'This recovery session can only enroll a replacement passkey after the waiting period.')
      const requireRecent = () => {
        if (!session || session.mode !== 'full' || now - session.authenticatedAt >= RECENT_MS) throw new IdentityError('stepup-required', 403, 'Confirm with your passkey before making this change.')
      }
      const establish = async (subjectId: string, credentialId?: string, mode: 'full' | 'recovery' = 'full', recoveryGeneration?: number) => {
        if (session) await store!.logout(session.hash)
        const issued = await store!.createSession(subjectId, now, mode, credentialId, recoveryGeneration)
        setCookie(sessionName, issued.secret, Math.floor((issued.expiry - now) / 1000))
      }
      if (action === 'register-options' || action === 'credential-options') {
        if (action === 'register-options' && session) throw new IdentityError('already-signed-in', 409)
        if (action === 'credential-options' && session?.mode === 'full') requireRecent()
        if (action === 'credential-options' && session?.mode === 'recovery' && now < (session.recoveryAvailableAt ?? Infinity)) throw new IdentityError('recovery-wait', 403, 'The 24-hour recovery waiting period has not ended.')
        if (action === 'register-options' && (!await store.limit('enroll-ip:' + address, 5, 24 * 60 * 60 * 1000, now) || !await store.limit('enroll-global', 100, 24 * 60 * 60 * 1000, now))) throw new IdentityError('enrollment-limited', 429)
        const subjectId = session?.subjectId ?? randomUUID()
        const displayName = session?.displayName ?? cleanText(body.displayName, 'IDGate member', 80)
        const credentials = session ? await store.credentials(subjectId) : []
        if (credentials.length >= 10 && session?.mode !== 'recovery') throw new IdentityError('credential-limit', 409, 'You can save up to ten passkeys.')
        const generated = await generateRegistrationOptions({ rpName: 'IDGate Identity Pilot', rpID: origin.hostname, userName: subjectId, userDisplayName: displayName, userID: Buffer.from(subjectId), attestationType: 'none', authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, excludeCredentials: credentials.map(c => ({ id: c.id, transports: c.transports })) })
        const ceremony = await store.ceremony({ purpose: action === 'register-options' ? 'register' : 'credential', challenge: generated.challenge, subjectId, displayName, sessionHash: session?.hash, expiresAt: now + CEREMONY_MS })
        setCookie(ceremonyName, ceremony, CEREMONY_MS / 1000)
        return res.status(200).json({ options: generated })
      }
      if (action === 'register-finish' || action === 'credential-finish') {
        if (action === 'credential-finish' && session?.mode === 'full') requireRecent()
        if (action === 'credential-finish' && session?.mode === 'recovery' && now < (session.recoveryAvailableAt ?? Infinity)) throw new IdentityError('recovery-wait', 403)
        const ceremony = await store.consumeCeremony(cookie(req, ceremonyName), action === 'register-finish' ? 'register' : 'credential', now, session?.hash)
        setCookie(ceremonyName, '', 0)
        if (!ceremony?.subjectId || action === 'credential-finish' && ceremony.subjectId !== session?.subjectId) throw new IdentityError('ceremony-expired', 400, 'Start a new passkey request. This one expired or was already used.')
        let verified
        try { verified = await verifyRegistrationResponse({ response: body.response as RegistrationResponseJSON, expectedChallenge: ceremony.challenge, expectedOrigin: origin.origin, expectedRPID: origin.hostname, requireUserVerification: true }) } catch { throw new IdentityError('passkey-verification-failed', 400, 'The passkey response could not be verified.') }
        if (!verified.verified || !verified.registrationInfo.userVerified) throw new IdentityError('passkey-verification-failed')
        const info = verified.registrationInfo
        const credential = { id: info.credential.id, publicKey: Buffer.from(info.credential.publicKey).toString('base64url'), counter: info.credential.counter, transports: info.credential.transports ?? [], label: cleanText(body.label, 'My passkey', 60), createdAt: now, backedUp: info.credentialBackedUp }
        let saved = false
        if (action === 'register-finish') saved = await store.newIdentity(ceremony.subjectId, ceremony.displayName ?? 'IDGate member', credential)
        else if (session?.mode === 'recovery') {
          saved = await store.completeRecovery(session, credential, now)
        } else saved = await store.addCredential(ceremony.subjectId, credential, session!.assuranceGeneration, session!.hash, now)
        if (!saved) throw new IdentityError('credential-conflict', 409, 'Your passkeys changed during this request. Refresh and try again.')
        if (session?.mode === 'recovery' && options.providers?.onRecovery) await options.providers.onRecovery(ctx(session))
        await store.audit(ceremony.subjectId, action === 'register-finish' ? 'account-enrolled' : session?.mode === 'recovery' ? 'account-recovered-reverification-required' : 'passkey-added', now)
        await establish(ceremony.subjectId, credential.id)
        return res.status(200).json({ ok: true })
      }
      if (action === 'login-options' || action === 'stepup-options') {
        if (action === 'stepup-options' && session?.mode !== 'full') throw new IdentityError('session-required', 401)
        const credentials = action === 'stepup-options' ? await store.credentials(session!.subjectId) : []
        const generated = await generateAuthenticationOptions({ rpID: origin.hostname, userVerification: 'required', ...(action === 'stepup-options' ? { allowCredentials: credentials.map(c => ({ id: c.id, transports: c.transports })) } : {}) })
        const ceremony = await store.ceremony({ purpose: action === 'login-options' ? 'login' : 'stepup', challenge: generated.challenge, subjectId: action === 'stepup-options' ? session!.subjectId : undefined, sessionHash: session?.hash, expiresAt: now + CEREMONY_MS })
        setCookie(ceremonyName, ceremony, CEREMONY_MS / 1000)
        return res.status(200).json({ options: generated })
      }
      if (action === 'login-finish' || action === 'stepup-finish') {
        const ceremony = await store.consumeCeremony(cookie(req, ceremonyName), action === 'login-finish' ? 'login' : 'stepup', now, session?.hash)
        setCookie(ceremonyName, '', 0)
        const response = body.response as AuthenticationResponseJSON
        if (!ceremony || typeof response?.id !== 'string' || response.id.length > 2048) throw new IdentityError('ceremony-expired', 400, 'Start a new passkey request. This one expired or was already used.')
        const credential = await store.credential(response.id)
        if (!credential || ceremony.subjectId && ceremony.subjectId !== credential.subjectId || action === 'stepup-finish' && credential.subjectId !== session?.subjectId) throw new IdentityError('passkey-verification-failed')
        // Discoverable authentication binds the returned user handle to the owner of the public key.
        if (response.response?.userHandle && Buffer.from(response.response.userHandle, 'base64url').toString() !== credential.subjectId) throw new IdentityError('passkey-verification-failed')
        let verified
        try { verified = await verifyAuthenticationResponse({ response, expectedChallenge: ceremony.challenge, expectedOrigin: origin.origin, expectedRPID: origin.hostname, credential: { id: credential.id, publicKey: Buffer.from(credential.publicKey, 'base64url'), counter: credential.counter, transports: credential.transports }, requireUserVerification: true }) } catch { throw new IdentityError('passkey-verification-failed', 400, 'The passkey response could not be verified.') }
        if (!verified.verified || !verified.authenticationInfo.userVerified || !await store.authenticateCredential(credential, verified.authenticationInfo.newCounter, verified.authenticationInfo.credentialBackedUp, now)) throw new IdentityError('passkey-verification-failed')
        await establish(credential.subjectId, credential.id)
        await store.audit(credential.subjectId, action === 'stepup-finish' ? 'passkey-stepup' : 'passkey-signin', now)
        return res.status(200).json({ ok: true })
      }
      if (action === 'credential-delete') {
        requireRecent()
        if (typeof body.credentialId !== 'string' || body.credentialId.length > 2048 || !await store.deleteCredential(session!.subjectId, body.credentialId, session!.assuranceGeneration, session!.hash, now)) throw new IdentityError('credential-not-removable', 409, 'Keep at least one passkey. Refresh if your passkeys changed.')
        await store.audit(session!.subjectId, 'passkey-removed', now)
        if (session!.credentialId === body.credentialId) setCookie(sessionName, '', 0)
        return res.status(200).json({ ok: true })
      }
      if (action === 'recovery-create') {
        requireRecent()
        if (!await store.limit('recovery-codes:' + session!.subjectId, 12, 24 * 60 * 60 * 1000, now)) throw new IdentityError('rate-limited', 429)
        const codes = await store.recoveryCodes(session!.subjectId, now, session!.assuranceGeneration, session!.hash)
        if (!codes) throw new IdentityError('session-required', 401)
        await store.audit(session!.subjectId, 'recovery-codes-replaced', now)
        return res.status(200).json({ codes })
      }
      if (action === 'recovery-start') {
        if (session) throw new IdentityError('already-signed-in', 409, 'Sign out before recovering an account.')
        if (!await store.limit('recover:' + address, 5, 15 * 60 * 1000, now) || !await store.limit('recover-global', 100, 60 * 60 * 1000, now)) throw new IdentityError('rate-limited', 429)
        if (typeof body.code !== 'string' || !/^[a-fA-F0-9-]{32,35}$/.test(body.code) || body.code.replace(/-/g, '').length !== 32) throw new IdentityError('recovery-code-invalid', 400, 'The recovery code is invalid or has already been used.')
        const recovered = await store.consumeRecovery(body.code, now)
        if (!recovered) throw new IdentityError('recovery-code-invalid', 400, 'The recovery code is invalid or has already been used.')
        await establish(recovered.subjectId, undefined, 'recovery', recovered.generation)
        await store.audit(recovered.subjectId, 'recovery-started-24h-wait', now)
        return res.status(200).json({ ok: true })
      }
      if (action === 'recovery-cancel') {
        requireRecent()
        if (!await store.cancelRecovery(session!.subjectId, session!.assuranceGeneration, session!.hash, now)) throw new IdentityError('session-required', 401)
        await store.audit(session!.subjectId, 'pending-recovery-cancelled', now)
        return res.status(200).json({ ok: true })
      }
      if (action === 'logout' || action === 'logout-all') {
        if (action === 'logout-all') { requireRecent(); if (!await store.logoutAll(session!.subjectId, session!.assuranceGeneration, session!.hash, now)) throw new IdentityError('session-required', 401) } else await store.logout(session!.hash)
        await store.audit(session!.subjectId, action === 'logout-all' ? 'all-sessions-ended' : 'signed-out', now)
        setCookie(sessionName, '', 0); setCookie(ceremonyName, '', 0)
        return res.status(200).json({ ok: true })
      }
      if ((/^(phone|proof)-/.test(action) || action === 'evidence-forget') && options.providers) return res.status(200).json(await options.providers.action(ctx(session!), body))
      throw new IdentityError('unknown-action', 400)
    } catch (error) {
      if (error instanceof IdentityError) return res.status(error.status).json({ error: error.code, message: error.message })
      // Provider/database response bodies, codes and identity documents must never reach logs.
      console.error(JSON.stringify({ event: 'idgate.identity', outcome: 'request-failed', method }))
      return res.status(503).json({ error: 'identity-unavailable', message: 'The identity service is temporarily unavailable. Please try again.' })
    }
  }
}
export default createIdentityHandler({ providers: createIdentityProviders({ env: process.env }) })
