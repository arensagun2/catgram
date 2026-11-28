import type { MediaType } from '../types'

export const MAX_MEDIA = 10
export const MAX_IMAGE_MB = 15
export const MAX_VIDEO_MB = 100

export function mediaTypeOf(file: File): MediaType | null {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  return null
}

/** Returns an error message, or null when the file can be uploaded. */
export function validateFile(file: File): string | null {
  const type = mediaTypeOf(file)
  if (!type) return `"${file.name}" isn't a photo or video.`
  const limit = type === 'image' ? MAX_IMAGE_MB : MAX_VIDEO_MB
  if (file.size > limit * 1024 * 1024) return `"${file.name}" is larger than ${limit} MB.`
  return null
}

function fitSize(w: number, h: number, maxDim: number) {
  const scale = Math.min(1, maxDim / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) }
}

function drawToBase64(source: CanvasImageSource, w: number, h: number, maxDim: number): string {
  const size = fitSize(w, h, maxDim)
  const canvas = document.createElement('canvas')
  canvas.width = size.w
  canvas.height = size.h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not supported in this browser.')
  ctx.drawImage(source, 0, 0, size.w, size.h)
  return canvas.toDataURL('image/jpeg', 0.82).split(',')[1]
}

/** Downscaled JPEG (base64, no data: prefix) used for AI moderation. */
export async function imageToBase64(file: Blob, maxDim = 768): Promise<string> {
  const bitmap = await createImageBitmap(file)
  try {
    return drawToBase64(bitmap, bitmap.width, bitmap.height, maxDim)
  } finally {
    bitmap.close()
  }
}

function waitFor(el: HTMLMediaElement, event: string, timeoutMs = 15000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup()
      reject(new Error('Timed out reading the video.'))
    }, timeoutMs)
    const onOk = () => { cleanup(); resolve() }
    const onErr = () => { cleanup(); reject(new Error('This video format could not be read. Try an MP4 file.')) }
    function cleanup() {
      window.clearTimeout(timer)
      el.removeEventListener(event, onOk)
      el.removeEventListener('error', onErr)
    }
    el.addEventListener(event, onOk, { once: true })
    el.addEventListener('error', onErr, { once: true })
  })
}

/** Evenly spaced still frames from a video (base64 JPEG), used for AI moderation. */
export async function videoFrames(file: Blob, count = 4, maxDim = 512): Promise<string[]> {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url
  try {
    await waitFor(video, 'loadeddata')
    const duration = Number.isFinite(video.duration) ? video.duration : 0
    const frames: string[] = []
    for (let i = 0; i < count; i++) {
      const t = duration > 0 ? (duration * (i + 1)) / (count + 1) : 0
      if (Math.abs(video.currentTime - t) > 0.01) {
        const seeked = waitFor(video, 'seeked')
        video.currentTime = t
        await seeked
      }
      frames.push(drawToBase64(video, video.videoWidth, video.videoHeight, maxDim))
      if (duration === 0) break
    }
    return frames
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

export function fileExtension(file: File): string {
  const fromName = file.name.split('.').pop()
  if (fromName && fromName.length <= 5 && fromName !== file.name) return fromName.toLowerCase()
  return file.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'bin'
}
