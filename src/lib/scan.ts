// Reading an appliance's rating label from a photo. The photo is shrunk on the device,
// sent to the app's own /api/scan route, read by a model on Amazon Bedrock, and not stored.
import { isNetworkError } from './backend'
import { accessToken } from './store'

export interface ScanResult {
  appliance: string | null
  watts: number | null
  amps: number | null
  volts: number | null
  /** The words on the label the numbers came from, so the user can check them. */
  quote: string | null
}

export type ScanOutcome =
  | { ok: true; result: ScanResult }
  | { ok: false; reason: 'signIn' | 'userLimit' | 'appLimit' | 'offline' | 'badPhoto' | 'failed' }

const MAX_SIDE = 1568

async function toJpegBase64(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob: Blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/jpeg', 0.85))
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export async function scanLabel(file: File): Promise<ScanOutcome> {
  let image: string
  try {
    image = await toJpegBase64(file)
  } catch {
    return { ok: false, reason: 'badPhoto' }
  }
  const token = await accessToken()
  if (!token) return { ok: false, reason: 'signIn' }
  try {
    const response = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ image }),
    })
    if (response.status === 401) return { ok: false, reason: 'signIn' }
    if (response.status === 429) {
      const body = (await response.json().catch(() => ({}))) as { reason?: string }
      return { ok: false, reason: body.reason === 'APP_LIMIT' ? 'appLimit' : 'userLimit' }
    }
    if (!response.ok) return { ok: false, reason: 'failed' }
    return { ok: true, result: (await response.json()) as ScanResult }
  } catch (error) {
    return { ok: false, reason: isNetworkError(error) ? 'offline' : 'failed' }
  }
}
