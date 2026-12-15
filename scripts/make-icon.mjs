// Генерирует build/icon.png (256×256) и build/icon.ico без внешних зависимостей:
// янтарный скруглённый квадрат с тёмным кинокадром и перфорацией.
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const SIZE = 256
const root = resolve(import.meta.dirname, '..')
mkdirSync(join(root, 'build'), { recursive: true })

const px = new Uint8Array(SIZE * SIZE * 4)

const set = (x, y, [r, g, b], a = 255) => {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return
  const i = (y * SIZE + x) * 4
  // альфа-композитинг поверх уже нарисованного
  const sa = a / 255
  const da = px[i + 3] / 255
  const oa = sa + da * (1 - sa)
  if (oa === 0) return
  px[i] = Math.round((r * sa + px[i] * da * (1 - sa)) / oa)
  px[i + 1] = Math.round((g * sa + px[i + 1] * da * (1 - sa)) / oa)
  px[i + 2] = Math.round((b * sa + px[i + 2] * da * (1 - sa)) / oa)
  px[i + 3] = Math.round(oa * 255)
}

const inRoundRect = (x, y, rx, ry, rw, rh, r) => {
  if (x < rx || y < ry || x >= rx + rw || y >= ry + rh) return false
  const cx = Math.min(Math.max(x, rx + r), rx + rw - 1 - r)
  const cy = Math.min(Math.max(y, ry + r), ry + rh - 1 - r)
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy <= r * r
}

const mix = (a, b, t) => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t)
]

const AMBER_TOP = [240, 176, 84]
const AMBER_BOTTOM = [196, 118, 26]
const INK = [28, 26, 24]
const CREAM = [253, 246, 232]

// фон: скруглённый квадрат с вертикальным градиентом
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    if (!inRoundRect(x, y, 12, 12, SIZE - 24, SIZE - 24, 56)) continue
    const t = (y - 12) / (SIZE - 24)
    set(x, y, mix(AMBER_TOP, AMBER_BOTTOM, t))
  }
}

// кинокадр: тёмный скруглённый прямоугольник
const FX = 52
const FY = 62
const FW = 152
const FH = 132
for (let y = FY; y < FY + FH; y++) {
  for (let x = FX; x < FX + FW; x++) {
    if (inRoundRect(x, y, FX, FY, FW, FH, 18)) set(x, y, INK)
  }
}

// перфорация сверху и снизу
const hole = (hx, hy) => {
  for (let y = hy; y < hy + 12; y++) {
    for (let x = hx; x < hx + 16; x++) {
      if (inRoundRect(x, y, hx, hy, 16, 12, 3)) set(x, y, AMBER_TOP, 235)
    }
  }
}
for (let i = 0; i < 4; i++) {
  const hx = FX + 16 + i * 32
  hole(hx, FY + 10)
  hole(hx, FY + FH - 22)
}

// треугольник «play» в центре кадра
const cx = FX + FW / 2 + 4
const cy = FY + FH / 2
const half = 30
for (let y = -half; y <= half; y++) {
  for (let x = -half; x <= half; x++) {
    // треугольник вершиной вправо
    if (x >= -half * 0.72 && x <= half && Math.abs(y) <= ((half - x) / (half + half * 0.72)) * half) {
      set(Math.round(cx + x), Math.round(cy + y), CREAM)
    }
  }
}

// ── PNG ──────────────────────────────────────────────────────
const crcTable = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  crcTable[n] = c >>> 0
}
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE)
for (let y = 0; y < SIZE; y++) {
  raw[y * (SIZE * 4 + 1)] = 0
  Buffer.from(px.buffer, y * SIZE * 4, SIZE * 4).copy(raw, y * (SIZE * 4 + 1) + 1)
}
const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(SIZE, 0)
ihdr.writeUInt32BE(SIZE, 4)
ihdr[8] = 8
ihdr[9] = 6
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0))
])
writeFileSync(join(root, 'build', 'icon.png'), png)

// ── ICO (одна запись 256×256, PNG внутри) ────────────────────
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(1, 4)
const entry = Buffer.alloc(16)
entry[0] = 0
entry[1] = 0
entry[2] = 0
entry[3] = 0
entry.writeUInt16LE(1, 4)
entry.writeUInt16LE(32, 6)
entry.writeUInt32LE(png.length, 8)
entry.writeUInt32LE(22, 12)
writeFileSync(join(root, 'build', 'icon.ico'), Buffer.concat([header, entry, png]))
console.log('icon.png и icon.ico созданы:', png.length, 'байт PNG')
