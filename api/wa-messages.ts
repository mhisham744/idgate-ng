import type { VercelRequest, VercelResponse } from '@vercel/node'
import { whatsAppStoreFromEnv } from '../server/whatsapp-store.js'

/**
 * Poll endpoint for the in-app WhatsApp test screen: returns the recent message
 * thread (oldest→newest) for a given peer number from the configured store.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const to = String(req.query.to ?? '').replace(/[^\d]/g, '')
  if (!to) return res.status(200).json({ messages: [] })
  try {
    const store = whatsAppStoreFromEnv()
    if (!store) return res.status(501).json({ error: 'Message store is not configured.' })
    const messages = await store.list(to)
    return res.status(200).json({ messages })
  } catch {
    return res.status(501).json({ error: 'Message store is not configured.' })
  }
}
