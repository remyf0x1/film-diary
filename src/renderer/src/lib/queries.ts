import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { LibraryFilter, SortSpec } from '@shared/types'

export const api = window.api

export function useTitles(filter: LibraryFilter, sort: SortSpec) {
  return useQuery({
    queryKey: ['titles', filter, sort],
    queryFn: () => api.titles.list(filter, sort),
    placeholderData: keepPreviousData
  })
}

export function useTitle(id: string | undefined) {
  return useQuery({
    queryKey: ['title', id],
    queryFn: () => api.titles.get(id!),
    enabled: !!id
  })
}

export function useFacets() {
  return useQuery({ queryKey: ['facets'], queryFn: () => api.titles.facets() })
}

export function useLists() {
  return useQuery({ queryKey: ['lists'], queryFn: () => api.lists.all() })
}

export function useList(id: string | undefined) {
  return useQuery({
    queryKey: ['list', id],
    queryFn: () => api.lists.get(id!),
    enabled: !!id
  })
}

export function useSettings() {
  return useQuery({ queryKey: ['settings'], queryFn: () => api.settings.get(), staleTime: Infinity })
}

export function useStats(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: ['stats', from, to],
    queryFn: () => api.stats.get(from, to),
    placeholderData: keepPreviousData,
    enabled: enabled && !!from && !!to
  })
}

export function useAppInfo() {
  return useQuery({ queryKey: ['appInfo'], queryFn: () => api.app.info(), staleTime: Infinity })
}

export function useBackups() {
  return useQuery({ queryKey: ['backups'], queryFn: () => api.backup.list() })
}

export function useMembership() {
  return useQuery({ queryKey: ['membership'], queryFn: () => api.lists.membership() })
}

export function useAutoExportStatus() {
  return useQuery({
    queryKey: ['autoExport'],
    queryFn: () => api.autoExport.status(),
    refetchInterval: 4000
  })
}
