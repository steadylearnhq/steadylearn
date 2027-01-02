import { Navigate, Route, Router, useLocation, type RouteSectionProps } from '@solidjs/router'
import CookieBanner from './components/CookieBanner'
import Footer from './components/Footer'
import Header from './components/Header'
import { GuestOnArrival, GuestOnly, RequireAuth } from './components/RouteGuards'
import Toast from './components/Toast'
import { saveFailure } from './lib/saved'
import Account from './pages/account/Account'
import Auth from './pages/auth/Auth'
import ExternalAuth from './pages/auth/ExternalAuth'
import Catalog from './pages/catalog/Catalog'
import CoursePage from './pages/course/Course'
import Dashboard from './pages/dashboard/Dashboard'
import Landing from './pages/landing/Landing'
import Lesson from './pages/lesson/Lesson'
import NotFound from './pages/NotFound'
import Pricing from './pages/pricing/Pricing'
import Checkout from './pages/subscription/Checkout'
import { Privacy, Terms } from './pages/legal/Legal'

function Layout(props: RouteSectionProps) {
  return (
    <div class="shell">
      <Header />
      {props.children}
      <Footer />
      <Toast message={saveFailure()} />
    </div>
  )
}

/** The subscription moved to the account page. Creem still returns members here after checkout, so the query goes along. */
function ToAccount() {
  const location = useLocation()
  return <Navigate href={`/account${location.search}`} />
}

/** Wraps every route, so the cookie sheet covers the standalone pages too. */
function Root(props: RouteSectionProps) {
  return (
    <>
      {props.children}
      <CookieBanner />
    </>
  )
}

function App() {
  return (
    <Router root={Root}>
      {/* Auth pages are standalone: no header or footer. */}
      <Route component={GuestOnArrival}>
        <Route path={['/login', '/signup']} component={Auth} />
      </Route>
      <Route path="/external-auth" component={ExternalAuth} />
      {/* The review before payment stands alone too. */}
      <Route component={RequireAuth}>
        <Route path="/subscription/checkout" component={Checkout} />
      </Route>
      <Route component={Layout}>
        <Route component={GuestOnly}>
          <Route path="/" component={Landing} />
        </Route>
        <Route component={RequireAuth}>
          <Route path="/dashboard" component={Dashboard} />
          {/* Where My courses was; the catalog shows them now. */}
          <Route path="/my-courses" component={() => <Navigate href="/catalog?status=started" />} />
          <Route path="/account" component={Account} />
          <Route path="/subscription" component={ToAccount} />
          <Route path="/courses/:id/lessons/:code/:stage?" component={Lesson} />
        </Route>
        {/* Open to everyone: members see their progress on the catalog and a course and their plan on the pricing page, and need the terms as much as visitors do. */}
        <Route path="/catalog" component={Catalog} />
        <Route path="/courses/:id" component={CoursePage} />
        <Route path="/pricing" component={Pricing} />
        <Route path="/terms" component={Terms} />
        <Route path="/privacy" component={Privacy} />
        <Route path="*" component={NotFound} />
      </Route>
    </Router>
  )
}

export default App
