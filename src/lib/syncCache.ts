import type { SharedWorld } from '@/lib/syncMerge'

export type Baseline = { rev: number; data: SharedWorld }
export class StoragePersistenceError extends Error {
  readonly cause?: unknown
  constructor(message = 'Browser storage could not save synchronization data.', cause?: unknown) {
    super(message)
    this.name = 'StoragePersistenceError'
    this.cause = cause
  }
}

const DATABASE = 'idgate-sync'
const STORE = 'snapshots'
const BASELINE = 'baseline'
const LEGACY_KEY = 'idgate.sync.v2'

function validBaseline(value: unknown): value is Baseline {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const candidate = value as Baseline
  return Number.isSafeInteger(candidate.rev) && candidate.rev >= 0 &&
    !!candidate.data && typeof candidate.data === 'object' && !Array.isArray(candidate.data) &&
    ['normals', 'virtuals', 'entities'].every(key => Array.isArray(candidate.data[key]))
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let completed = false
    let request: IDBOpenDBRequest
    const fail = (cause?: unknown) => {
      completed = true
      reject(new StoragePersistenceError('Synchronization storage is unavailable.', cause))
    }
    try { request = indexedDB.open(DATABASE, 1) } catch (error) { fail(error); return }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
    }
    request.onerror = () => fail(request.error)
    request.onblocked = () => fail(new Error('Another tab blocked synchronization storage.'))
    request.onsuccess = () => {
      const db = request.result
      if (completed) { db.close(); return }
      completed = true
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

async function readBaseline(): Promise<Baseline | null> {
  const db = await openDatabase()
  try {
    return await new Promise<Baseline | null>((resolve, reject) => {
      let value: unknown
      const transaction = db.transaction(STORE, 'readonly')
      transaction.oncomplete = () => resolve(validBaseline(value) ? value : null)
      transaction.onabort = transaction.onerror = () => reject(new StoragePersistenceError('Synchronization data could not be read.', transaction.error))
      const request = transaction.objectStore(STORE).get(BASELINE)
      request.onsuccess = () => { value = request.result }
    })
  } catch (error) {
    throw error instanceof StoragePersistenceError ? error : new StoragePersistenceError(undefined, error)
  } finally { db.close() }
}

async function writeBaseline(baseline: Baseline, onlyIfMissing = false): Promise<Baseline> {
  if (!validBaseline(baseline)) throw new StoragePersistenceError('Invalid synchronization baseline.')
  const db = await openDatabase()
  try {
    return await new Promise<Baseline>((resolve, reject) => {
      let saved = baseline
      const transaction = db.transaction(STORE, 'readwrite')
      transaction.oncomplete = () => resolve(saved)
      transaction.onabort = transaction.onerror = () => reject(new StoragePersistenceError('Synchronization data could not be saved.', transaction.error))
      const store = transaction.objectStore(STORE)
      const put = () => {
        try { store.put(baseline, BASELINE) } catch (error) {
          transaction.abort()
          reject(new StoragePersistenceError('Synchronization data could not be saved.', error))
        }
      }
      if (!onlyIfMissing) put()
      else {
        // A slow legacy migration must not replace a newer baseline saved by another tab.
        const existing = store.get(BASELINE)
        existing.onsuccess = () => {
          if (validBaseline(existing.result)) saved = existing.result
          else put()
        }
      }
    })
  } catch (error) {
    throw error instanceof StoragePersistenceError ? error : new StoragePersistenceError(undefined, error)
  } finally { db.close() }
}

/** Use IndexedDB so a second full snapshot cannot consume the app's localStorage quota. */
export async function saveSyncBaseline(baseline: Baseline): Promise<void> {
  await writeBaseline(baseline)
}

export async function loadSyncBaseline(): Promise<Baseline | null> {
  const saved = await readBaseline()
  let raw: string | null
  try { raw = localStorage.getItem(LEGACY_KEY) } catch (error) { throw new StoragePersistenceError(undefined, error) }
  if (!raw) return saved
  let legacy: unknown
  try { legacy = JSON.parse(raw) } catch { return saved }
  if (!validBaseline(legacy)) return saved
  // Also finish cleanup if an earlier migration stopped after its IDB commit.
  const migrated = await writeBaseline(legacy, true)
  try {
    // Remove only this migrated cache, only after a committed IDB transaction.
    if (localStorage.getItem(LEGACY_KEY) === raw) localStorage.removeItem(LEGACY_KEY)
  } catch (error) { throw new StoragePersistenceError(undefined, error) }
  return migrated
}
