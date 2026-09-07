import { createRouter, createRoute, createRootRoute, Outlet, redirect } from '@tanstack/react-router'
import { refreshSession } from '@/lib/refreshSession'
import { useAuthStore } from '@/stores/authStore'
import { isTokenExpired } from '@/lib/jwt'
import { AppLayout } from '@/layouts/AppLayout'
import { LoginPage } from '@/features/auth/LoginPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage'
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage'
import { ClientsListPage } from '@/features/clients/ClientsListPage'
import { ClientFormPage } from '@/features/clients/ClientFormPage'
import { ProductsListPage } from '@/features/products/ProductsListPage'
import { ProductFormPage } from '@/features/products/ProductFormPage'
import { KitsListPage } from '@/features/kits/KitsListPage'
import { KitFormPage } from '@/features/kits/KitFormPage'
import { QuotesListPage } from '@/features/quotes/QuotesListPage'
import { QuoteFormPage } from '@/features/quotes/QuoteFormPage'
import { QuoteDetailPage } from '@/features/quotes/QuoteDetailPage'
import { QuoteVersionFormPage } from '@/features/quotes/QuoteVersionFormPage'
import { ExpensesListPage } from '@/features/expenses/ExpensesListPage'
import { ExpenseFormPage } from '@/features/expenses/ExpenseFormPage'
import { FinanceDashboardPage } from '@/features/finance/FinanceDashboardPage'
import { CashBookPage } from '@/features/finance/CashBookPage'
import { DrePage } from '@/features/finance/DrePage'
import { UsersListPage } from '@/features/users/UsersListPage'
import { UserFormPage } from '@/features/users/UserFormPage'
import { OrganizationsPage } from '@/features/organizations/OrganizationsPage'
import { OrganizationSettingsPage } from '@/features/organizations/OrganizationSettingsPage'
import { ClausesManagementPage } from '@/features/clauses/ClausesManagementPage'
import { WorksListPage } from '@/features/works/WorksListPage'
import { WorkDetailPage } from '@/features/works/WorkDetailPage'
import { WorkCostsPage } from '@/features/works/WorkCostsPage'
import { WorksTemplatesPage } from '@/features/works/WorksTemplatesPage'
import { LandingPage } from '@/pages/LandingPage'
import { SignupPage } from '@/pages/SignupPage'
import { SubscriptionRequiredPage } from '@/pages/SubscriptionRequiredPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { PublicQuotePage } from '@/pages/public/PublicQuotePage'
import { PublicChangeOrderPage } from '@/pages/public/PublicChangeOrderPage'
import { canAccessRoute } from './permissions'

const rootRoute = createRootRoute({ component: () => <Outlet /> })

function requireRouteAccess(route: string): void {
  const { user } = useAuthStore.getState()
  if (!canAccessRoute(route, user?.role)) throw redirect({ to: '/home' })
}

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: LoginPage,
  validateSearch: (search: Record<string, unknown>): { registered?: boolean } => ({
    registered: search.registered === 'true' ? true : undefined,
  }),
})

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
})

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  component: ResetPasswordPage,
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
})

const publicQuoteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/p/quotes/$token',
  component: PublicQuotePage,
})

const publicChangeOrderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/p/change-orders/$token',
  component: PublicChangeOrderPage,
})

const accountRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/account',
  component: ChangePasswordPage,
})

const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: LandingPage,
})

const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signup',
  component: SignupPage,
  validateSearch: (search: Record<string, unknown>) => ({
    canceled: search.canceled === 'true',
  }),
})

const subscriptionRequiredRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/subscription-required',
  component: SubscriptionRequiredPage,
  beforeLoad: () => {
    const { accessToken } = useAuthStore.getState()
    if (!accessToken) throw redirect({ to: '/login' })
  },
})

const authenticatedRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_authenticated',
  component: AppLayout,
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
  component: DashboardPage,
})

const clientsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clients',
  component: ClientsListPage,
  beforeLoad: () => requireRouteAccess('/clients'),
})

const clientCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clients/new',
  component: ClientFormPage,
  beforeLoad: () => requireRouteAccess('/clients'),
})

const clientEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clients/$id/edit',
  component: ClientFormPage,
  beforeLoad: () => requireRouteAccess('/clients'),
})

const productsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/products',
  component: ProductsListPage,
  beforeLoad: () => requireRouteAccess('/products'),
})

const productCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/products/new',
  component: ProductFormPage,
  beforeLoad: () => requireRouteAccess('/products'),
})

const productEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/products/$id/edit',
  component: ProductFormPage,
  beforeLoad: () => requireRouteAccess('/products'),
})

const kitsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/kits',
  component: KitsListPage,
  beforeLoad: () => requireRouteAccess('/kits'),
})

const kitCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/kits/new',
  component: KitFormPage,
  beforeLoad: () => requireRouteAccess('/kits'),
})

const kitEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/kits/$id/edit',
  component: KitFormPage,
  beforeLoad: () => requireRouteAccess('/kits'),
})

const quotesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes',
  component: QuotesListPage,
  beforeLoad: () => requireRouteAccess('/quotes'),
})

const quoteCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes/new',
  component: QuoteFormPage,
  beforeLoad: () => requireRouteAccess('/quotes'),
})

const quoteDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes/$id',
  component: QuoteDetailPage,
  beforeLoad: () => requireRouteAccess('/quotes'),
})

const quoteAddVersionRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/quotes/$id/versions/new',
  component: QuoteVersionFormPage,
  beforeLoad: () => requireRouteAccess('/quotes'),
})

const worksRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/works',
  component: WorksListPage,
  beforeLoad: () => requireRouteAccess('/works'),
})

const workDetailRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/works/$id',
  component: WorkDetailPage,
  beforeLoad: () => requireRouteAccess('/works'),
})

const workCostsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/works/$id/costs',
  component: WorkCostsPage,
  beforeLoad: () => requireRouteAccess('/works'),
})

const workTemplatesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/works/templates',
  component: WorksTemplatesPage,
  beforeLoad: () => requireRouteAccess('/works/templates'),
})

const expensesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses',
  component: ExpensesListPage,
  beforeLoad: () => requireRouteAccess('/expenses'),
})

const expenseCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses/new',
  component: ExpenseFormPage,
  beforeLoad: () => requireRouteAccess('/expenses'),
})

const expenseEditRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/expenses/$id/edit',
  component: ExpenseFormPage,
  beforeLoad: () => requireRouteAccess('/expenses'),
})

const financeDashboardRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/finance',
  component: FinanceDashboardPage,
  beforeLoad: () => requireRouteAccess('/finance'),
})

const cashBookRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/cash-book',
  component: CashBookPage,
  beforeLoad: () => requireRouteAccess('/cash-book'),
})

const dreRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/dre',
  component: DrePage,
  beforeLoad: () => requireRouteAccess('/dre'),
})

const usersRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/users',
  component: UsersListPage,
  beforeLoad: () => requireRouteAccess('/users'),
})

const userCreateRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/users/new',
  component: UserFormPage,
  beforeLoad: () => requireRouteAccess('/users'),
})

const organizationsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/organizations',
  component: OrganizationsPage,
  beforeLoad: () => requireRouteAccess('/organizations'),
})

const settingsRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/settings',
  component: OrganizationSettingsPage,
  beforeLoad: () => requireRouteAccess('/settings'),
})

const clausesRoute = createRoute({
  getParentRoute: () => authenticatedRoute,
  path: '/clauses',
  component: ClausesManagementPage,
  beforeLoad: () => requireRouteAccess('/clauses'),
})

const routeTree = rootRoute.addChildren([
  loginRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  landingRoute,
  signupRoute,
  subscriptionRequiredRoute,
  publicQuoteRoute,
  publicChangeOrderRoute,
  authenticatedRoute.addChildren([
    homeRoute,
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

export const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
