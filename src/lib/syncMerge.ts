export type SharedWorld = Record<string, any>
export const sameValue = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Merge independent edits; never silently choose a winner for conflicting edits. */
export function mergeWorld(base: SharedWorld, local: SharedWorld, remote: SharedWorld): { data: SharedWorld; conflicts: string[] } {
  // IDGate Passes were added after existing devices had saved their baselines.
  // An omitted collection means that an older client has no opinion about it;
  // it must not mean deleting every pass. Normalize before whole-world equality
  // shortcuts, and keep an explicit [] distinct from an omitted property.
  if ((base.idgatePasses === undefined || Array.isArray(base.idgatePasses)) &&
    [base, local, remote].some(world => Array.isArray(world.idgatePasses))) {
    const baselinePasses = base.idgatePasses ?? []
    const withPasses = (world: SharedWorld) => world.idgatePasses === undefined ? { ...world, idgatePasses: baselinePasses } : world
    base = withPasses(base); local = withPasses(local); remote = withPasses(remote)
  }
  const conflicts: string[] = []
  const merge = (before: any, mine: any, theirs: any, path: string): any => {
    // The preference map did not exist before v1.8. Different users can still
    // make their first selections independently against that older snapshot.
    if (path === 'quickAccessByNormal' && before === undefined && mine && theirs &&
      typeof mine === 'object' && typeof theirs === 'object' && !Array.isArray(mine) && !Array.isArray(theirs)) before = {}
    if (sameValue(mine, before)) return theirs
    if (sameValue(theirs, before) || sameValue(mine, theirs)) return mine
    const object = (value: any) => value !== null && typeof value === 'object' && !Array.isArray(value)
    if ([before, mine, theirs].every(Array.isArray)) {
      // Shortcut arrays express order as well as membership. Concurrent changes
      // to one person must be reviewed, not silently unioned or reordered.
      if (path.startsWith('quickAccessByNormal.')) { conflicts.push(path); return mine }
      const all = [...before, ...mine, ...theirs]
      if (all.every(item => object(item) && typeof item.id === 'string')) {
        const index = (items: any[]) => new Map(items.map(item => [item.id, item]))
        const b = index(before), l = index(mine), r = index(theirs)
        return [...new Set([...theirs.map((item: any) => item.id), ...mine.map((item: any) => item.id), ...before.map((item: any) => item.id)])]
          .map(id => merge(b.get(id), l.get(id), r.get(id), path + '.' + id)).filter(item => item !== undefined)
      }
      // Primitive arrays in the shared world are membership lists (read-by, IDs, etc.).
      if (all.every(item => typeof item === 'string')) {
        const deleted = new Set(before.filter((item: string) => !mine.includes(item) || !theirs.includes(item)))
        return [...new Set([...theirs, ...mine])].filter(item => !deleted.has(item))
      }
    }
    if (object(before) && object(mine) && object(theirs)) {
      const result: SharedWorld = {}
      for (const key of new Set([...Object.keys(before), ...Object.keys(mine), ...Object.keys(theirs)])) {
        if (['__proto__', 'prototype', 'constructor'].includes(key)) continue
        const value = merge(before[key], mine[key], theirs[key], path ? path + '.' + key : key)
        if (value !== undefined) result[key] = value
      }
      return result
    }
    conflicts.push(path)
    return mine
  }
  return { data: merge(base, local, remote, ''), conflicts }
}

/** Accept app exports and legacy persisted snapshots, without session or executable keys. */
export function parseBackup(value: unknown, actionKeys: string[] = []): SharedWorld {
  const envelope = value as any
  const data = envelope?.data ?? envelope?.state ?? envelope
  if (!data || typeof data !== 'object' || Array.isArray(data) || !['normals', 'virtuals', 'entities'].every(key => Array.isArray(data[key]))) throw new Error('invalid-backup')
  const clean: SharedWorld = {}
  // Preserve unfamiliar data slices so an older open tab cannot delete a newer collection.
  for (const key of Object.keys(data)) if (!['__proto__', 'prototype', 'constructor', 'active', 'normalId', '_localSyncBaseRev', ...actionKeys].includes(key)) clean[key] = data[key]
  return clean
}
