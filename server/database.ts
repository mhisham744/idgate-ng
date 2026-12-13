import { neon } from '@neondatabase/serverless'

export type Query = (statement: string, parameters?: unknown[]) => Promise<Record<string, unknown>[]>

let currentUrl = ''
let currentQuery: Query | undefined

/** The dedicated connection avoids accidentally writing into another project's database. */
export function neonQueryFromEnv(env: NodeJS.ProcessEnv = process.env): Query | null {
  const url = env.IDGATE_STATE_DATABASE_URL
  if (!url) return null
  if (!currentQuery || currentUrl !== url) {
    const client = neon(url)
    currentQuery = (statement, parameters = []) => client.query(statement, parameters)
    currentUrl = url
  }
  return currentQuery
}

/** Retry schema initialization after a transient failure, once per warm instance otherwise. */
export function initializeOnce(query: Query, schema: string): () => Promise<void> {
  let pending: Promise<void> | undefined
  return () => {
    if (!pending) pending = query(schema).then(() => undefined).catch(error => {
      pending = undefined
      throw error
    })
    return pending
  }
}
