import type { CommunicationArea } from '@/types'

/** Internal codes identify areas independently of their user-written descriptions. */
export function isCommunicationAreaCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z0-9]{12}$/.test(value) && /[A-Z]/.test(value) && /\d/.test(value)
}

// Stable legacy fallback: no clock/random input, and no changes to existing addresses.
function legacyCode(id: string, attempt = 0): string {
  let hash = 14695981039346656037n
  for (const byte of new TextEncoder().encode('idgate-area:' + id + ':' + attempt)) {
    hash ^= BigInt(byte)
    hash = BigInt.asUintN(64, hash * 1099511628211n)
  }
  return 'L' + hash.toString(36).toUpperCase().padStart(10, '0').slice(-10) + String(hash % 10n)
}

/** Resolve missing old codes in a stable ID order, avoiding every saved valid code. */
export function communicationAreaCodes(areas: readonly CommunicationArea[]): Map<string, string> {
  const result = new Map<string, string>(), used = new Set<string>()
  const ordered = [...areas].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  for (const area of ordered) if (isCommunicationAreaCode(area.internalCode)) {
    result.set(area.id, area.internalCode); used.add(area.internalCode)
  }
  for (const area of ordered) {
    if (result.has(area.id)) continue
    let attempt = 0, code = legacyCode(area.id)
    while (used.has(code)) code = legacyCode(area.id, ++attempt)
    result.set(area.id, code); used.add(code)
  }
  return result
}

export function communicationAreaCode(area: CommunicationArea, areas: readonly CommunicationArea[] = []): string {
  if (isCommunicationAreaCode(area.internalCode)) return area.internalCode
  const peers = areas.some(item => item.id === area.id) ? areas : [...areas, area]
  return communicationAreaCodes(peers).get(area.id)!
}

/** Generate once at creation; retries collisions rather than ever reusing a code. */
export function createCommunicationAreaCode(
  areas: readonly CommunicationArea[],
  entropy: () => Uint8Array = () => crypto.getRandomValues(new Uint8Array(12)),
): string {
  const used = new Set(communicationAreaCodes(areas).values())
  const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  for (let attempt = 0; attempt < 128; attempt++) {
    const bytes = entropy()
    if (bytes.length < 12) throw new Error('communication-area-code-entropy')
    // A letter and a digit are guaranteed, with ten independently random positions.
    const code = String.fromCharCode(65 + bytes[0] % 26) + Array.from(bytes.slice(1, 11), byte => characters[byte % 36]).join('') + String(bytes[11] % 10)
    if (!used.has(code)) return code
  }
  throw new Error('communication-area-code-exhausted')
}
