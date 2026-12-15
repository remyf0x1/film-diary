function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

/** Локальная полночь для даты YYYY-MM-DD. */
export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(s: string, n: number): string {
  const d = parseISODate(s)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

export function diffDays(a: string, b: string): number {
  const ms = parseISODate(b).getTime() - parseISODate(a).getTime()
  return Math.round(ms / 86400000)
}

export function addMonths(s: string, n: number): string {
  const d = parseISODate(s)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, lastDay))
  return toISODate(d)
}

export function startOfMonth(s: string): string {
  const d = parseISODate(s)
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1))
}

export function endOfMonth(s: string): string {
  const d = parseISODate(s)
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

/** Понедельник недели, в которую попадает дата. */
export function startOfWeek(s: string): string {
  const d = parseISODate(s)
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow)
  return toISODate(d)
}

export function nowISO(): string {
  return new Date().toISOString()
}
