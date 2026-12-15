import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HashRouter } from 'react-router-dom'
import { AppFrame } from './app/AppFrame'
import { ToastProvider } from './components/ui/toast'
import { ThemeProvider } from './lib/theme'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 0,
      refetchOnWindowFocus: false,
      staleTime: 5_000
    }
  }
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ThemeProvider>
          <HashRouter>
            <AppFrame />
          </HashRouter>
        </ThemeProvider>
      </ToastProvider>
    </QueryClientProvider>
  )
}
