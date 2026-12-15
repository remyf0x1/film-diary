import { createContext, useContext } from 'react'
import type { SearchResult, TitleDetail } from '@shared/types'

export interface UIContextValue {
  openNewTitle: () => void
  openEditTitle: (title: TitleDetail) => void
  openAddPrefill: (result: SearchResult) => void
  openPalette: () => void
}

export const UIContext = createContext<UIContextValue>({
  openNewTitle: () => undefined,
  openEditTitle: () => undefined,
  openAddPrefill: () => undefined,
  openPalette: () => undefined
})

export function useUI(): UIContextValue {
  return useContext(UIContext)
}
