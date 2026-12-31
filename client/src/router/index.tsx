import { validateSourceSearch } from '@/features/pending/source-search'
import { validatePendingSearch } from '@/features/pending/pending-search'
import { validateWorksSearch } from '@/features/works/works-search'
import { createRouter, createRoute, createRootRoute, lazyRouteComponent, Outlet, redirect } from '@tanstack/react-router'
import { refreshSession } from '@/lib/refreshSession'
import { rollbar } from '@/lib/rollbar'
import { RouteError } from '@/components/RouteError'
import { useAuthStore } from '@/stores/authStore'
import { isTokenExpired } from '@/lib/jwt'
import { LandingPage } from '@/pages/LandingPage'
import { canAccessRoute } from './permissions'
import { whatsappAccessOptions } from '@/features/whatsapp/access'
import { queryClient } from '@/lib/queryClient'

const rootRoute = createRootRoute({ component: () => <Outlet /> })

function requireRouteAccess(route: string): void {
  const { user } = useAuthStore.getState()
  if (!canAccessRoute(route, user?.role)) throw redirect({ to: '/home' })
}

async function requireWhatsappAccess(route: string) {
  requireRouteAccess(route)
  const { user } = useAuthStore.getState()
  const access = await queryClient.fetchQuery(whatsappAccessOptions(user?.userId))
  if (!access.allowed) throw redirect({ to: '/pending' })
}

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: lazyRouteComponent(() => import('@/features/auth/LoginPage'), 'LoginPage'),
  validateSearch: (search: Record<string, unknown>): { registered?: boolean } => ({
    registered: search.registered === 'true' ? true : undefined,
  }),
})

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: lazyRouteComponent(() => import('@/features/auth/ForgotPasswordPage'), 'ForgotPasswordPage'),
})

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  component: lazyRouteComponent(() => import('@/features/auth/ResetPasswordPage'), 'ResetPasswordPage'),
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
})

const publicQuoteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/p/quotes/$token',
  component: lazyRouteComponent(() => import('@/pages/public/PublicQuotePage'), 'PublicQuotePage'),
})

const publicChangeOrderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/p/change-orders/$token',
  component: lazyRouteComponent(() => import('@/pages/public/PublicChangeOrderPage'), 'PublicChangeOrderPage'),
})

const publicWorkPortalRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/acompanhar/$token',
  component: lazyRouteComponent(() => import('@/pages/public/PublicWorkPortalPage'), 'PublicWorkPortalPage'),
})

// "Parar de receber" link of the trial e-mails (o = organization, t = signature).
const stopTrialEmailsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/parar-emails',
  validateSearch: (search: Record<string, unknown>) => ({
    o: typeof search.o === 'string' ? search.o.slice(0, 100) : undefined,
    t: typeof search.t === 'string' ? search.t.slice(0, 100) : undefined,
  }),
  component: lazyRouteComponent(() => import('@/pages/public/StopTrialEmailsRoute'), 'StopTrialEmailsRoute'),
})

// Unlisted internal reference (noindex): tokens, type, components and copy rules.
const designSystemRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/design-system',
  component: lazyRouteComponent(() => import('@/pages/DesignSystemPage'), 'DesignSystemPage'),
})

const accountRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/account',
  component: lazyRouteComponent(() => import('@/features/auth/ChangePasswordPage'), 'ChangePasswordPage'),
})

const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LandingPage,
})

const linksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/links',
  component: lazyRouteComponent(() => import('@/pages/LinksPage'), 'LinksPage'),
})

const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signup',
  component: lazyRouteComponent(() => import('@/pages/SignupPage'), 'SignupPage'),
  validateSearch: (search: Record<string, unknown>) => ({
    canceled: search.canceled === 'true',
  }),
})

const subscriptionRequiredRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/subscription-required',
  component: lazyRouteComponent(() => import('@/pages/SubscriptionRequiredPage'), 'SubscriptionRequiredPage'),
  beforeLoad: () => {
    const { accessToken } = useAuthStore.getState()
    if (!accessToken) throw redirect({ to: '/login' })
  },
})

const authenticatedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_authenticated',
  component: lazyRouteComponent(() => import('@/layouts/AppLayout'), 'AppLayout'),
  beforeLoad: async () => {
    const { accessToken } = useAuthStore.getState()
    if (accessToken && !isTokenExpired(accessToken)) return
    try {
      await refreshSession()
    } catch {
      useAuthStore.getState().clearAuth()
      throw redirect({ to: '/login' })
    }
  },
})

const homeRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/home',
  component: lazyRouteComponent(() => import('@/pages/DashboardPage'), 'DashboardPage'),
})

const pendingRoute = createRoute({
  getParentRoute: () => authenticatedRoute, path: '/pending',
  component: lazyRouteComponent(() => import('@/features/pending/PendingPage'), 'PendingPage'),
  beforeLoad: () => requireRouteAccess('/pending'), validateSearch: validatePendingSearch,
})

const whatsappSettingsRoute = createRoute({
  getParentRoute: () => authenticatedRoute, path: '/pending/whatsapp',
  component: lazyRouteComponent(() => import('@/features/whatsapp/WhatsappSettingsPage'), 'WhatsappSettingsPage'),
  beforeLoad: () => requireWhatsappAccess('/pending/whatsapp'),
})
const whatsappEvidenceRoute = createRoute({
  getParentRoute: () => authenticatedRoute, path: '/pending/whatsapp/$id',
  component: lazyRouteComponent(() => import('@/features/whatsapp/WhatsappEvidencePage'), 'WhatsappEvidencePage'),
  beforeLoad: () => requireWhatsappAccess('/pending'),
  validateSearch: (search: Record<string, unknown>) => ({ returnTo: typeof search.returnTo === 'string' && /^\/pending(?:\?|$)/.test(search.returnTo) ? search.returnTo : undefined }),
})

const clientsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clients',
  component: lazyRouteComponent(() => import('@/features/clients/ClientsListPage'), 'ClientsListPage'),
  beforeLoad: () => requireRouteAccess('/clients'),
})

const clientCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clients/new',
  component: lazyRouteComponent(() => import('@/features/clients/ClientFormPage'), 'ClientFormPage'),
  beforeLoad: () => requireRouteAccess('/clients'),
})

const clientEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clients/$id/edit',
  component: lazyRouteComponent(() => import('@/features/clients/ClientFormPage'), 'ClientFormPage'),
  beforeLoad: () => requireRouteAccess('/clients'),
})

const productsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/products',
  component: lazyRouteComponent(() => import('@/features/products/ProductsListPage'), 'ProductsListPage'),
  beforeLoad: () => requireRouteAccess('/products'),
})

const productCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/products/new',
  component: lazyRouteComponent(() => import('@/features/products/ProductFormPage'), 'ProductFormPage'),
  beforeLoad: () => requireRouteAccess('/products'),
})

const productEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/products/$id/edit',
  component: lazyRouteComponent(() => import('@/features/products/ProductFormPage'), 'ProductFormPage'),
  beforeLoad: () => requireRouteAccess('/products'),
})

const kitsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/kits',
  component: lazyRouteComponent(() => import('@/features/kits/KitsListPage'), 'KitsListPage'),
  beforeLoad: () => requireRouteAccess('/kits'),
})

const kitCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/kits/new',
  component: lazyRouteComponent(() => import('@/features/kits/KitFormPage'), 'KitFormPage'),
  beforeLoad: () => requireRouteAccess('/kits'),
})

const kitEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/kits/$id/edit',
  component: lazyRouteComponent(() => import('@/features/kits/KitFormPage'), 'KitFormPage'),
  beforeLoad: () => requireRouteAccess('/kits'),
})

const quotesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes',
  component: lazyRouteComponent(() => import('@/features/quotes/QuotesListPage'), 'QuotesListPage'),
  beforeLoad: () => requireRouteAccess('/quotes'),
})

const quoteCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes/new',
  component: lazyRouteComponent(() => import('@/features/quotes/QuoteFormPage'), 'QuoteFormPage'),
  beforeLoad: () => requireRouteAccess('/quotes'),
})

const quoteDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes/$id',
  component: lazyRouteComponent(() => import('@/features/quotes/QuoteDetailPage'), 'QuoteDetailPage'),
  beforeLoad: () => requireRouteAccess('/quotes'),
})

const quoteAddVersionRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes/$id/versions/new',
  component: lazyRouteComponent(() => import('@/features/quotes/QuoteVersionFormPage'), 'QuoteVersionFormPage'),
  beforeLoad: () => requireRouteAccess('/quotes'),
})

const worksRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/works',
  component: lazyRouteComponent(() => import('@/features/works/WorksListPage'), 'WorksListPage'),
  beforeLoad: () => requireRouteAccess('/works'),
  validateSearch: validateWorksSearch,
})

const workDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/works/$id',
  component: lazyRouteComponent(() => import('@/features/works/WorkDetailPage'), 'WorkDetailPage'),
  validateSearch: validateSourceSearch,
  beforeLoad: () => requireRouteAccess('/works'),
})

const workCostsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/works/$id/costs',
  component: lazyRouteComponent(() => import('@/features/works/WorkCostsPage'), 'WorkCostsPage'),
  validateSearch: validateSourceSearch,
  beforeLoad: () => requireRouteAccess('/works'),
})

const workTemplatesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/works/templates',
  component: lazyRouteComponent(() => import('@/features/works/WorksTemplatesPage'), 'WorksTemplatesPage'),
  beforeLoad: () => requireRouteAccess('/works/templates'),
})

const expensesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses',
  component: lazyRouteComponent(() => import('@/features/expenses/ExpensesListPage'), 'ExpensesListPage'),
  beforeLoad: () => requireRouteAccess('/expenses'),
})

const expenseCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses/new',
  component: lazyRouteComponent(() => import('@/features/expenses/ExpenseFormPage'), 'ExpenseFormPage'),
  beforeLoad: () => requireRouteAccess('/expenses'),
})

const expenseEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses/$id/edit',
  component: lazyRouteComponent(() => import('@/features/expenses/ExpenseFormPage'), 'ExpenseFormPage'),
  beforeLoad: () => requireRouteAccess('/expenses'),
})

const financeDashboardRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/finance',
  component: lazyRouteComponent(() => import('@/features/finance/FinanceDashboardPage'), 'FinanceDashboardPage'),
  validateSearch: validateSourceSearch,
  beforeLoad: () => requireRouteAccess('/finance'),
})

const cashBookRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/cash-book',
  component: lazyRouteComponent(() => import('@/features/finance/CashBookPage'), 'CashBookPage'),
  beforeLoad: () => requireRouteAccess('/cash-book'),
})

const dreRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/dre',
  component: lazyRouteComponent(() => import('@/features/finance/DrePage'), 'DrePage'),
  beforeLoad: () => requireRouteAccess('/dre'),
})

const usersRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/users',
  component: lazyRouteComponent(() => import('@/features/users/UsersListPage'), 'UsersListPage'),
  beforeLoad: () => requireRouteAccess('/users'),
})

const userCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/users/new',
  component: lazyRouteComponent(() => import('@/features/users/UserFormPage'), 'UserFormPage'),
  beforeLoad: () => requireRouteAccess('/users'),
})

const organizationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/organizations',
  component: lazyRouteComponent(() => import('@/features/organizations/OrganizationsPage'), 'OrganizationsPage'),
  beforeLoad: () => requireRouteAccess('/organizations'),
})

const settingsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/settings',
  component: lazyRouteComponent(() => import('@/features/organizations/OrganizationSettingsPage'), 'OrganizationSettingsPage'),
  beforeLoad: () => requireRouteAccess('/settings'),
})

const clausesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clauses',
  component: lazyRouteComponent(() => import('@/features/clauses/ClausesManagementPage'), 'ClausesManagementPage'),
  beforeLoad: () => requireRouteAccess('/clauses'),
})

const routeTree = rootRoute.addChildren([
  loginRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  landingRoute,
  linksRoute,
  signupRoute,
  stopTrialEmailsRoute,
  subscriptionRequiredRoute,
  publicQuoteRoute,
  publicChangeOrderRoute,
  publicWorkPortalRoute,
  designSystemRoute,
  authenticatedRoute.addChildren([
    homeRoute,
    pendingRoute,
    whatsappSettingsRoute,
    whatsappEvidenceRoute,
    clientsRoute,
    clientCreateRoute,
    clientEditRoute,
    productsRoute,
    productCreateRoute,
    productEditRoute,
    kitsRoute,
    kitCreateRoute,
    kitEditRoute,
    quotesRoute,
    quoteCreateRoute,
    quoteDetailRoute,
    quoteAddVersionRoute,
    worksRoute,
    workCostsRoute,
    workDetailRoute,
    workTemplatesRoute,
    expensesRoute,
    expenseCreateRoute,
    expenseEditRoute,
    financeDashboardRoute,
    cashBookRoute,
    dreRoute,
    usersRoute,
    userCreateRoute,
    organizationsRoute,
    settingsRoute,
    clausesRoute,
    accountRoute,
  ]),
])

export const router = createRouter({
  routeTree,
  // An error component is what makes the router mount a catch boundary; without it onCatch never fires.
  defaultErrorComponent: RouteError,
  defaultOnCatch: (error) => rollbar.error(error as Error),
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
