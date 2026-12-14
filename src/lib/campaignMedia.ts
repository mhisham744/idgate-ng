import type { AdvertisingMedia } from '@/types/advertising'
import { validAdvertisingMedia } from '@/lib/advertising'

export const CAMPAIGN_MEDIA_LIMIT = 3 * 1024 * 1024
const mediaTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm']

/** Browser decoding catches broken files before an upload is attempted. */
export function inspectCampaignFile(file: File): Promise<{ kind: 'image' | 'video'; duration?: number }> {
  if (!file.size || file.size > CAMPAIGN_MEDIA_LIMIT) return Promise.reject(new Error('media-too-large'))
  if (!mediaTypes.includes(file.type)) return Promise.reject(new Error('unsupported-media-or-duration'))
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), video = file.type.startsWith('video/')
    const element = video ? document.createElement('video') : new Image()
    const done = (error?: string) => {
      clearTimeout(timer); element.removeAttribute('src'); URL.revokeObjectURL(url)
      if (error) reject(new Error(error))
    }
    const timer = setTimeout(() => done('unsupported-media-or-duration'), 12000)
    element.onerror = () => done('unsupported-media-or-duration')
    if (video) {
      const player = element as HTMLVideoElement
      player.preload = 'metadata'
      player.onloadedmetadata = () => {
        const duration = player.duration
        if (!Number.isFinite(duration) || duration <= 0 || duration > 10) { done('unsupported-media-or-duration'); return }
        done(); resolve({ kind: 'video', duration })
      }
    } else (element as HTMLImageElement).onload = () => { done(); resolve({ kind: 'image' }) }
    element.src = url
  })
}

export async function uploadCampaignMedia(file: File, normalId: string, virtualId: string, requestId: string, signal?: AbortSignal): Promise<AdvertisingMedia> {
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('media-unavailable'))
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.readAsDataURL(file)
  })
  const response = await fetch('/api/media', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ normalId, virtualId, requestId, name: file.name.slice(0, 200), type: file.type, content }) })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'media-unavailable')
  if (!validAdvertisingMedia(body) || !body.id) throw new Error('media-unavailable')
  return body as AdvertisingMedia
}
