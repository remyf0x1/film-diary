import type { LibraryFilter, SortSpec, TitleCard } from '@shared/types'

function norm(s: string): string {
  return s.toLowerCase().replace(/ё/g, 'е').trim()
}

function matchesQuery(card: TitleCard, q: string): boolean {
  const tokens = norm(q).split(/\s+/).filter(Boolean)
  if (!tokens.length) return true
  const haystack = norm(
    [
      card.titleLocalized,
      card.titleOriginal,
      card.director,
      card.year ? String(card.year) : '',
      card.genres.join(' '),
      card.tags.join(' '),
      card.cast.join(' '),
      card.mood
    ].join(' ')
  )
  return tokens.every((t) => haystack.includes(t))
}

function decadeOf(year: number | null): string | null {
  if (!year) return null
  return `${Math.floor(year / 10) * 10}-е`
}

export function filterCards(cards: TitleCard[], f: LibraryFilter): TitleCard[] {
  return cards.filter((c) => {
    if (f.q && !matchesQuery(c, f.q)) return false
    if (f.kinds?.length && !f.kinds.includes(c.kind)) return false
    if (f.genre && !c.genres.includes(f.genre)) return false
    if (f.decade && decadeOf(c.year) !== f.decade) return false
    if (f.yearFrom != null && (c.year == null || c.year < f.yearFrom)) return false
    if (f.yearTo != null && (c.year == null || c.year > f.yearTo)) return false
    if (f.ratingMin != null && (c.rating == null || c.rating < f.ratingMin)) return false
    if (f.ratingMax != null && (c.rating == null || c.rating > f.ratingMax)) return false
    if (f.director && norm(c.director) !== norm(f.director)) return false
    if (f.actor && !c.cast.some((a) => norm(a) === norm(f.actor!))) return false
    if (f.country && !c.countries.some((x) => norm(x) === norm(f.country!))) return false
    if (f.tag && !c.tags.includes(f.tag)) return false
    if (f.statuses?.length && !f.statuses.includes(c.watchStatus)) return false
    if (f.mood && norm(c.mood) !== norm(f.mood)) return false
    if (f.unwatchedOnly && c.entryCount > 0) return false
    return true
  })
}

export function sortCards(cards: TitleCard[], sort: SortSpec): TitleCard[] {
  const dir = sort.dir === 'asc' ? 1 : -1
  const list = [...cards]
  const byTitle = (a: TitleCard, b: TitleCard) =>
    (a.titleLocalized || a.titleOriginal).localeCompare(b.titleLocalized || b.titleOriginal, 'ru')

  list.sort((a, b) => {
    switch (sort.key) {
      case 'title':
        return byTitle(a, b) * dir
      case 'rating': {
        const av = a.rating ?? -1
        const bv = b.rating ?? -1
        if (av !== bv) return (av - bv) * dir
        return byTitle(a, b)
      }
      case 'year': {
        const av = a.year ?? 0
        const bv = b.year ?? 0
        if (av !== bv) return (av - bv) * dir
        return byTitle(a, b)
      }
      case 'added': {
        const c = a.createdAt.localeCompare(b.createdAt)
        if (c !== 0) return c * dir
        return byTitle(a, b)
      }
      case 'runtime': {
        const av = a.runtimeMin ?? 0
        const bv = b.runtimeMin ?? 0
        if (av !== bv) return (av - bv) * dir
        return byTitle(a, b)
      }
      case 'entries': {
        if (a.entryCount !== b.entryCount) return (a.entryCount - b.entryCount) * dir
        return byTitle(a, b)
      }
      case 'recent':
      default: {
        const av = a.lastWatched ?? ''
        const bv = b.lastWatched ?? ''
        if (av !== bv) return av < bv ? -dir : dir
        return byTitle(a, b)
      }
    }
  })
  return list
}

export function applyLibraryQuery(cards: TitleCard[], filter: LibraryFilter, sort: SortSpec): TitleCard[] {
  return sortCards(filterCards(cards, filter), sort)
}
