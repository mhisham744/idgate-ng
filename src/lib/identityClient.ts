import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import type { IdentityStatus } from '@/types/identityAssurance'

export class IdentityRequestError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code)
    this.name = 'IdentityRequestError'
  }
}

/** Cookies carry authentication; no identity token is stored in browser storage. */
export async function identityRequest<T>(
  action?: string,
  data: Record<string, unknown> = {},
  csrf?: string,
): Promise<T> {
  const controller = new AbortController()
  const deadline = window.setTimeout(() => controller.abort(), 30_000)
  try {
    const response = await fetch('/api/identity', {
      signal: controller.signal,
      method: action ? 'POST' : 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: action ? { 'Content-Type': 'application/json', ...(csrf ? { 'x-idgate-csrf': csrf } : {}) } : {},
      ...(action ? { body: JSON.stringify({ ...data, action }) } : {}),
    })
    let value: any
    try {
      value = await response.json()
    } catch {
      throw new IdentityRequestError('service-unavailable', response.status)
    }
    if (!response.ok)
      throw new IdentityRequestError(
        typeof value?.error === 'string' ? value.error : 'service-unavailable',
        response.status,
      )
    return value as T
  } catch (error) {
    if (controller.signal.aborted) throw new IdentityRequestError('request-timeout', 408)
    throw error
  } finally {
    window.clearTimeout(deadline)
  }
}

export const identityStatus = () => identityRequest<IdentityStatus>()

export async function identityPasskey(
  kind: 'register' | 'login' | 'stepup' | 'credential',
  csrf?: string,
  displayName?: string,
  label?: string,
) {
  const result = await identityRequest<{ options: any }>(kind + '-options', displayName ? { displayName } : {}, csrf)
  const response =
    kind === 'register' || kind === 'credential'
      ? await startRegistration({ optionsJSON: result.options })
      : await startAuthentication({ optionsJSON: result.options })
  await identityRequest(kind + '-finish', { response, ...(label ? { label } : {}) }, csrf)
}

/** The client and server must agree on the exact contracted verification origin. */
export function trustedIdentityRedirect(
  value: unknown,
  expectedOrigin = import.meta.env.VITE_IDENTITY_PROOF_ORIGIN,
): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value),
      expected = new URL(expectedOrigin || '')
    const validOrigin =
      expected.protocol === 'https:' &&
      expected.pathname === '/' &&
      !expected.search &&
      !expected.hash &&
      !expected.username &&
      !expected.password
    return validOrigin && url.origin === expected.origin && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}
