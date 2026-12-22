import { create } from 'zustand'
import { useStore, normalizeData } from '@/store'
import { mergeWorld, parseBackup, sameValue } from '@/lib/syncMerge'
import type { SharedWorld } from '@/lib/syncMerge'
import { loadSyncBaseline, saveSyncBaseline, StoragePersistenceError } from '@/lib/syncCache'
import type { Baseline } from '@/lib/syncCache'

const ENDPOINT = '/api/state'
const POLL_MS = 30_000
const IDLE_MS = 120_000
const LOCAL_SYNC_REV = '_localSyncBaseRev'
const hadSavedData = !!localStorage.getItem('idgate.app')
type Phase = 'connecting' | 'synced' | 'pending' | 'offline' | 'local' | 'conflict' | 'review-local' | 'needs-recovery' | 'update-required' | 'storage-error'
const pausedPhases: Phase[] = ['local', 'conflict', 'review-local', 'needs-recovery', 'update-required', 'storage-error']
export const useSyncStatus = create<{ phase: Phase; lastSyncedAt: number | null; canRestore: boolean }>(() => ({ phase: 'connecting', lastSyncedAt: null, canRestore: hadSavedData }))
let retryAction = () => {}
let restoreAction: (data?: SharedWorld) => Promise<boolean> = async () => false
let acceptRemoteAction: () => Promise<boolean> = async () => false
export const retrySync = () => retryAction()
export const restoreSharedData = (data?: SharedWorld) => restoreAction(data)
export const loadSharedData = () => acceptRemoteAction()

function stripBinaries(value: any): any {
  if (Array.isArray(value)) return value.map(stripBinaries)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !['dataUrl', 'photo', 'image', '__proto__', 'prototype', 'constructor'].includes(key))
    .map(([key, item]) => [key, stripBinaries(item)]))
  return value
}
// An empty additive collection does not make an older snapshot dirty. Keep the
// actual [] in snapshots so intentional removal of existing passes still syncs.
function sameSyncedWorld(a: SharedWorld, b: SharedWorld): boolean {
  const withoutEmptyPasses = (world: SharedWorld) => {
    if (!Array.isArray(world.idgatePasses) || world.idgatePasses.length) return world
    const { idgatePasses: _empty, ...rest } = world
    return rest
  }
  return sameValue(withoutEmptyPasses(a), withoutEmptyPasses(b))
}
export function sharedSnapshot(): SharedWorld {
  return stripBinaries(Object.fromEntries(Object.entries(useStore.getState()).filter(([key, value]) => !['active', 'normalId', LOCAL_SYNC_REV].includes(key) && typeof value !== 'function')))
}
export function readBackup(value: unknown): SharedWorld { return parseBackup(value, Object.entries(useStore.getState()).filter(([, value]) => typeof value === 'function').map(([key]) => key)) }
export function downloadSyncBackup() {
  const payload = { format: 'idgate-backup', version: 1, exportedAt: new Date().toISOString(), data: sharedSnapshot() }
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url; link.download = 'idgate-backup-' + new Date().toISOString().slice(0, 10) + '.json'; link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function keepLocalBinaries(remote: SharedWorld): SharedWorld {
  const local = useStore.getState()
  const previous = <T extends { id: string }>(items: T[]) => new Map(items.map(item => [item.id, item]))
  const normals = previous(local.normals), posts = previous(local.posts), credentials = previous(local.credentials)
  return { ...remote,
    normals: remote.normals.map((person: any) => {
      const old = normals.get(person.id)
      return { ...person, ...(old?.photo && !person.photo ? { photo: old.photo } : {}),
        ...(old?.career?.cv?.dataUrl && person.career?.cv && !person.career.cv.dataUrl ? { career: { ...person.career, cv: { ...person.career.cv, dataUrl: old.career.cv.dataUrl } } } : {}) }
    }),
    ...(Array.isArray(remote.posts) ? { posts: remote.posts.map((post: any) => posts.get(post.id)?.image && !post.image ? { ...post, image: posts.get(post.id)!.image } : post) } : {}),
    ...(Array.isArray(remote.credentials) ? { credentials: remote.credentials.map((credential: any) => credentials.get(credential.id)?.photo && !credential.photo ? { ...credential, photo: credentials.get(credential.id)!.photo } : credential) } : {}),
  }
}

let stopPrevious: (() => void) | undefined
/** Revision-only polling while active; persistent local edits, backoff and conflict-safe writes. */
export function startSync(): () => void {
  stopPrevious?.()
  let stopped = false, applying = false, busy = false, initialized = false, failures = 0
  let lastActivity = Date.now(), nextAttemptAt = 0, recoveryRevision = 0, timer: ReturnType<typeof setTimeout> | undefined
  let baseline: Baseline | null = null, cacheLoaded = false, unpairedBaseline = false
  const initialLocal = sharedSnapshot()
  let outstanding: AbortController | undefined
  const phase = (value: Phase) => { if (!stopped) useSyncStatus.setState({ phase: value }) }
  const persistLocal = (rev?: number) => {
    applying = true
    try { useStore.setState(rev === undefined ? {} : { [LOCAL_SYNC_REV]: rev }) }
    catch (error) { throw new StoragePersistenceError('Your latest changes could not be saved on this device.', error) }
    finally { applying = false }
  }
  const saveBaseline = async (rev: number, data: SharedWorld) => {
    // A committed baseline must never get ahead of the primary saved workspace.
    persistLocal(rev)
    await saveSyncBaseline({ rev, data })
    if (stopped) return
    baseline = { rev, data }
    unpairedBaseline = false
    useSyncStatus.setState({ lastSyncedAt: Date.now() })
  }
  const apply = (data: SharedWorld) => {
    applying = true
    try {
      useStore.setState(keepLocalBinaries(normalizeData(readBackup(data))))
      useStore.getState().sweepDeadlines()
      const state = useStore.getState()
      if (state.onboarded && !state.active && state.normals.length) state.signIn(state.normals[0].id)
    } catch (error) { throw new StoragePersistenceError('The shared copy could not be saved on this device.', error) }
    finally { applying = false }
  }
  const active = () => document.visibilityState === 'visible' && navigator.onLine && Date.now() - lastActivity < IDLE_MS
  const schedule = (delay = POLL_MS) => {
    clearTimeout(timer)
    if (!stopped && active() && !pausedPhases.includes(useSyncStatus.getState().phase)) timer = setTimeout(() => void cycle(), delay)
  }
  const request = async (method: string, body?: unknown, since?: number) => {
    const abort = new AbortController(); outstanding = abort
    const timeout = setTimeout(() => abort.abort(), 15_000)
    try { return await fetch(ENDPOINT + '?protocol=2' + (since == null ? '' : '&since=' + since), {
      method, headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: abort.signal, cache: 'no-store',
    }) } finally { clearTimeout(timeout) }
  }
  const cycle = async (force = false) => {
    if (stopped || busy || (!force && !active())) return
    if (!force && Date.now() < nextAttemptAt) { schedule(nextAttemptAt - Date.now()); return }
    if (!force && pausedPhases.includes(useSyncStatus.getState().phase)) return
    busy = true
    try {
      if (!cacheLoaded) {
        const cached = await loadSyncBaseline()
        if (stopped) return
        baseline = cached ? { rev: cached.rev, data: readBackup(cached.data) } : null
        // Another tab may have saved a newer baseline, then this tab saved stale
        // primary data. Never interpret that mismatched pair as user deletions.
        unpairedBaseline = !!baseline && (useStore.getState() as unknown as SharedWorld)[LOCAL_SYNC_REV] !== baseline.rev
        cacheLoaded = true
      }
      const response = await request('GET', undefined, initialized ? baseline?.rev : undefined)
      if (stopped) return
      if (response.status === 404) { phase('local'); return }
      if (response.status === 428) { phase('update-required'); return }
      if (!response.ok && response.status !== 304) throw new Error('unavailable')
      if (response.status !== 304) {
        const remote = await response.json()
        if (stopped) return
        if (!Number.isSafeInteger(remote.rev) || remote.rev < 0) throw new Error('invalid-revision')
        if (!remote.data) { recoveryRevision = remote.rev; initialized = true; phase('needs-recovery'); return }
        const data = readBackup(remote.data), mine = sharedSnapshot()
        if (unpairedBaseline) { phase('review-local'); return }
        if (!baseline && hadSavedData && !sameSyncedWorld(mine, data)) { phase('review-local'); return }
        if (baseline && !sameSyncedWorld(mine, baseline.data)) {
          const merged = mergeWorld(baseline.data, mine, data)
          if (merged.conflicts.length) { phase('conflict'); return }
          apply(merged.data); await saveBaseline(remote.rev, data)
        } else {
          const merged = mergeWorld(baseline?.data ?? initialLocal, mine, data)
          if (merged.conflicts.length) { phase('conflict'); return }
          apply(merged.data); await saveBaseline(remote.rev, data)
        }
      }
      initialized = true
      if (stopped || !baseline) return
      const outgoing = sharedSnapshot()
      if (!sameSyncedWorld(outgoing, baseline.data)) {
        persistLocal()
        phase('pending')
        const write = await request('PUT', { baseRev: baseline.rev, data: outgoing })
        if (stopped) return
        if (write.status === 409) { failures = 0; schedule(250); return }
        if (write.status === 428) { phase('update-required'); return }
        if (!write.ok) throw new Error('write-unavailable')
        const result = await write.json()
        if (stopped) return
        if (!Number.isSafeInteger(result.rev)) throw new Error('invalid-revision')
        // The server can expire authority while saving. Pair its revision with
        // the exact committed world, preserving edits made during the request.
        const committed = result.data === undefined ? outgoing : readBackup(result.data)
        if (result.data !== undefined) {
          const merged = mergeWorld(outgoing, sharedSnapshot(), committed)
          if (merged.conflicts.length) { phase('conflict'); return }
          apply(merged.data)
        }
        await saveBaseline(result.rev, committed)
      }
      if (stopped) return
      failures = 0; nextAttemptAt = 0
      phase(sameSyncedWorld(sharedSnapshot(), baseline.data) ? 'synced' : 'pending')
      schedule(useSyncStatus.getState().phase === 'pending' ? 800 : POLL_MS)
    } catch (error) {
      if (stopped) return
      if (error instanceof StoragePersistenceError) { phase('storage-error'); return }
      failures++; phase('offline')
      const delay = Math.min(300_000, 15_000 * 2 ** Math.min(failures - 1, 5))
      nextAttemptAt = Date.now() + delay; schedule(delay)
    } finally { busy = false }
  }
  const resume = () => {
    const wasIdle = Date.now() - lastActivity >= IDLE_MS
    lastActivity = Date.now()
    if (wasIdle || ['offline', 'connecting'].includes(useSyncStatus.getState().phase)) void cycle()
    else if (!timer) schedule(useSyncStatus.getState().phase === 'pending' ? 800 : POLL_MS)
  }
  const visibility = () => { if (document.visibilityState === 'visible') { lastActivity = Date.now(); void cycle() } else clearTimeout(timer) }
  const unsubscribe = useStore.subscribe(() => {
    if (stopped || applying) return
    const state = useSyncStatus.getState().phase
    if (baseline && !sameSyncedWorld(sharedSnapshot(), baseline.data) && !pausedPhases.includes(state)) {
      if (state !== 'offline') phase('pending')
      schedule(state === 'offline' ? Math.min(300_000, 15_000 * 2 ** Math.min(failures - 1, 5)) : 800)
    }
  })
  retryAction = () => { lastActivity = Date.now(); void cycle(true) }
  restoreAction = async (imported?: SharedWorld) => {
    if (stopped || busy || useSyncStatus.getState().phase !== 'needs-recovery' || (!imported && !hadSavedData)) return false
    busy = true
    try {
      const beforeRestore = sharedSnapshot()
      const data = imported ? readBackup(imported) : beforeRestore
      persistLocal()
      const response = await request('PUT', { baseRev: recoveryRevision, data })
      if (stopped) return false
      if (response.status === 409) { phase('conflict'); return false }
      if (!response.ok) throw new Error('restore-unavailable')
      const result = await response.json(), { rev } = result
      if (stopped) return false
      if (!Number.isSafeInteger(rev)) throw new Error('invalid-revision')
      const committed = result.data === undefined ? data : readBackup(result.data)
      const merged = mergeWorld(beforeRestore, sharedSnapshot(), committed)
      apply(merged.data); await saveBaseline(rev, committed)
      if (stopped) return false
      initialized = true; failures = 0; lastActivity = Date.now()
      phase(merged.conflicts.length ? 'conflict' : sameSyncedWorld(sharedSnapshot(), committed) ? 'synced' : 'pending')
      schedule(useSyncStatus.getState().phase === 'pending' ? 800 : POLL_MS)
      return true
    } catch (error) { phase(error instanceof StoragePersistenceError ? 'storage-error' : 'offline'); return false } finally { busy = false }
  }
  acceptRemoteAction = async () => {
    if (stopped || busy) return false
    busy = true
    try {
      const response = await request('GET')
      if (!response.ok || stopped) return false
      const remote = await response.json()
      if (stopped) return false
      if (!remote.data || !Number.isSafeInteger(remote.rev)) return false
      const data = readBackup(remote.data)
      downloadSyncBackup(); apply(data); await saveBaseline(remote.rev, data)
      if (stopped) return false
      initialized = true; phase('synced'); failures = 0; lastActivity = Date.now(); schedule()
      return true
    } catch (error) { if (error instanceof StoragePersistenceError) phase('storage-error'); return false } finally { busy = false }
  }
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('focus', visibility); window.addEventListener('online', visibility)
  window.addEventListener('pointerdown', resume, { passive: true }); window.addEventListener('keydown', resume)
  phase('connecting'); void cycle()
  const stop = () => {
    stopped = true; clearTimeout(timer); outstanding?.abort(); unsubscribe()
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('focus', visibility); window.removeEventListener('online', visibility)
    window.removeEventListener('pointerdown', resume); window.removeEventListener('keydown', resume)
    if (stopPrevious === stop) { stopPrevious = undefined; retryAction = () => {}; restoreAction = async () => false; acceptRemoteAction = async () => false }
  }
  stopPrevious = stop
  return stop
}
