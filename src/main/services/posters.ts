import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { nativeImage, net } from 'electron'
import { tuneAccent } from '../util/color'

let postersDir = ''

export function initPosters(dir: string): void {
  postersDir = dir
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
}

export function getPostersDir(): string {
  return postersDir
}

export function posterAbsPath(filename: string): string {
  return join(postersDir, filename)
}

function safeName(s: string): string {
  return s.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80)
}

/** Скачивает изображение в локальный кэш. Возвращает имя файла или null, если сеть недоступна. */
export async function cacheImageFromUrl(url: string | null, prefix: string): Promise<string | null> {
  if (!url) return null
  try {
    const res = await net.fetch(url, { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    const type = res.headers.get('content-type') || ''
    if (!type.startsWith('image/')) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length < 500) return null
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
    const filename = `${safeName(prefix)}.${ext}`
    writeFileSync(posterAbsPath(filename), buf)
    return filename
  } catch {
    return null
  }
}

export function copyLocalImage(srcPath: string): string | null {
  try {
    if (!existsSync(srcPath)) return null
    const ext = (extname(srcPath) || '.jpg').toLowerCase()
    if (!['.jpg', '.jpeg', '.png', '.webp', '.avif'].includes(ext)) return null
    const filename = `local-${randomUUID()}${ext}`
    copyFileSync(srcPath, posterAbsPath(filename))
    return filename
  } catch {
    return null
  }
}

/** Доминирующий акцент из постера: усредняем уменьшенную копию, отбрасывая почти чёрные и белые пиксели. */
export function accentFromPoster(filename: string | null): string | null {
  if (!filename) return null
  const full = posterAbsPath(filename)
  if (!existsSync(full)) return null
  try {
    const img = nativeImage.createFromPath(full)
    if (img.isEmpty()) return null
    const small = img.resize({ width: 24, height: 36, quality: 'good' })
    const bmp = small.toBitmap()
    const isBgra = process.platform === 'win32'
    let r = 0
    let g = 0
    let b = 0
    let weight = 0
    for (let i = 0; i + 3 < bmp.length; i += 4) {
      const c0 = bmp[i]
      const c1 = bmp[i + 1]
      const c2 = bmp[i + 2]
      const pr = isBgra ? c2 : c0
      const pg = c1
      const pb = isBgra ? c0 : c2
      const lum = 0.299 * pr + 0.587 * pg + 0.114 * pb
      if (lum < 28 || lum > 232) continue
      r += pr
      g += pg
      b += pb
      weight += 1
    }
    if (weight === 0) return null
    return tuneAccent(Math.round(r / weight), Math.round(g / weight), Math.round(b / weight))
  } catch {
    return null
  }
}

export function deletePosterFile(filename: string | null): void {
  if (!filename) return
  try {
    const full = posterAbsPath(filename)
    if (existsSync(full)) unlinkSync(full)
  } catch {
    // файл мог быть уже удалён
  }
}
