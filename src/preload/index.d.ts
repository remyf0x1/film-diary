import type { DiaryApi } from '@shared/api'

declare global {
  interface Window {
    api: DiaryApi
  }
}

export {}
