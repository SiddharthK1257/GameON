import { useEffect, useState, createContext, useContext, useCallback, lazy, Suspense } from 'react';
import { Routes, Route, useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { useTheme } from './lib/theme';
import { getSocket } from './lib/socket';
import { Navbar, Footer, RequireAuth, Loading } from './components/layout';
import { GlobalBackground } from './components/GlobalBackground';
import { IntroOverlay } from './components/brand/IntroOverlay';
import { SnowLayer, SeasonalDecor } from './components/seasonal/Seasonal';
import { AnnouncementPopup } from './components/news/AnnouncementPopup';

// HomePage stays eager (it is the LCP / first paint). Every other route is
// code-split so the initial bundle only ships what the first screen needs;
// heavy chunks (dash.js trailers, admin, checkout) load on navigation.
import HomePage from './pages/HomePage';
const StorePage = lazy(() => import('./pages/StorePage'));
const DiscoverPage = lazy(() => import('./pages/DiscoverPage'));
const RecommendationsPage = lazy(() => import('./pages/RecommendationsPage'));
const NewsPage = lazy(() => import('./pages/NewsPage'));
const DownloadsPage = lazy(() => import('./pages/DownloadsPage'));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'));
const CategoryPage = lazy(() => import('./pages/CategoryPage'));
const GameDetailPage = lazy(() => import('./pages/GameDetailPage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrderSuccessPage = lazy(() => import('./pages/OrderSuccessPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const LibraryPage = lazy(() => import('./pages/LibraryPage'));
const FriendsPage = lazy(() => import('./pages/FriendsPage'));
const CommunityPage = lazy(() => import('./pages/CommunityPage'));
const GroupPage = lazy(() => import('./pages/GroupPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const DiscussionPage = lazy(() => import('./pages/DiscussionPage'));

// Scrolls to top on route change (PUSH/REPLACE). Back/forward (POP) keeps the
// browser's natural restoration instead of forcing top. Keyed on pathname only
// so in-page search-param changes (store pagination/filters) don't yank the
// scroll position; those handle their own scrolling explicitly.
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const navType = useNavigationType();
  useEffect(() => {
    if (navType === 'POP') return;
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) { el.scrollIntoView({ behavior: 'smooth' }); return; }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pathname, hash, navType]);
  return null;
}

// ---- lightweight toast system ----
const ToastCtx = createContext<(msg: string, kind?: 'success' | 'error' | 'info') => void>(() => {});
export const useToast = () => useContext(ToastCtx);

function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: string }[]>([]);
  const push = useCallback((msg: string, kind = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] space-y-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-fadeUp rounded-lg px-4 py-3 text-sm shadow-card border ${
              t.kind === 'success'
                ? 'bg-neon-green/10 border-neon-green/40 text-neon-green'
                : t.kind === 'error'
                ? 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                : 'bg-ink-800 border-ink-600 text-slate-200'
            }`}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export default function App() {
  const fetchUser = useAuth((s) => s.fetchUser);
  const user = useAuth((s) => s.user);
  const loading = useAuth((s) => s.loading);
  const theme = useTheme((s) => s.theme);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fetchUser().finally(() => setReady(true));
  }, [fetchUser]);

  // keep socket connected while logged in
  useEffect(() => {
    if (user) getSocket();
  }, [user]);

  const content = (
    <ToastProvider>
      <div className={`min-h-screen flex flex-col ${theme === 'christmas' ? 'theme-christmas' : ''}`}>
        <ScrollToTop />
        {/* shared futuristic backdrop behind every page */}
        <GlobalBackground />
        <SeasonalDecor />
        <SnowLayer />
        <Navbar />
        <main className="flex-1 relative z-10">
          <Suspense fallback={<div className="py-32 grid place-items-center"><Loading /></div>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/store" element={<StorePage />} />
            <Route path="/discover" element={<DiscoverPage />} />
            <Route path="/recommendations" element={<RequireAuth><RecommendationsPage /></RequireAuth>} />
            <Route path="/news" element={<NewsPage />} />
            <Route path="/downloads" element={<RequireAuth><DownloadsPage /></RequireAuth>} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/categories/:slug" element={<CategoryPage />} />
            <Route path="/games/:slug" element={<GameDetailPage />} />
            <Route path="/discussions/:id" element={<DiscussionPage />} />
            <Route path="/wishlist" element={<RequireAuth><WishlistPage /></RequireAuth>} />
            <Route path="/cart" element={<RequireAuth><CartPage /></RequireAuth>} />
            <Route path="/checkout" element={<RequireAuth><CheckoutPage /></RequireAuth>} />
            <Route path="/orders/success/:id" element={<RequireAuth><OrderSuccessPage /></RequireAuth>} />
            <Route path="/orders" element={<RequireAuth><OrdersPage /></RequireAuth>} />
            <Route path="/library" element={<RequireAuth><LibraryPage /></RequireAuth>} />
            <Route path="/friends" element={<RequireAuth><FriendsPage /></RequireAuth>} />
            <Route path="/community" element={<CommunityPage />} />
            <Route path="/groups/:slug" element={<GroupPage />} />
            <Route path="/messages" element={<RequireAuth><MessagesPage /></RequireAuth>} />
            <Route path="/messages/:conversationId" element={<RequireAuth><MessagesPage /></RequireAuth>} />
            <Route path="/notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
            <Route path="/u/:username" element={<ProfilePage />} />
            <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/admin" element={<RequireAuth admin><AdminPage /></RequireAuth>} />
            <Route path="*" element={<div className="py-32 text-center text-slate-500">Page not found — <a className="text-accent-soft underline" href="/">go home</a></div>} />
          </Routes>
          </Suspense>
        </main>
        <Footer />
        <AnnouncementPopup />
      </div>
    </ToastProvider>
  );

  if (!ready && loading) {
    return (
      <>
        <IntroOverlay ready={false} />
        <div className="min-h-screen grid place-items-center"><Loading /></div>
      </>
    );
  }

  return (
    <>
      <IntroOverlay ready={ready} />
      {content}
    </>
  );
}
