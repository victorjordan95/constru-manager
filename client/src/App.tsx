import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { HelmetProvider } from 'react-helmet-async'
import { router } from '@/router'
import { queryClient } from '@/lib/queryClient'
import { setNavigateToLogin, setNavigateToSubscriptionRequired } from '@/lib/axios'

setNavigateToLogin(() => void router.navigate({ to: '/login' }))
setNavigateToSubscriptionRequired(() => void router.navigate({ to: '/subscription-required' }))

function App() {
  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </HelmetProvider>
  )
}

export default App
