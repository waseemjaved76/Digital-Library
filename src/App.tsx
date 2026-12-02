import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { AuthPage } from './components/AuthPage';
import { AdminDashboardPage } from './components/AdminDashboardPage';
import { BookDetailsPage } from './components/BookDetailsPage';
import { CataloguePage } from './components/CataloguePage';
import { ContactPage } from './components/ContactPage';
import { HomePage } from './components/HomePage';
import { Navbar } from './components/Navbar';
import { SubscriptionPaymentPage } from './components/SubscriptionPaymentPage';
import { UserDashboardPage } from './components/UserDashboardPage';
import { auth } from './lib/firebase';
import { apiRequest, getMemoryUserToken, setMemoryUserToken } from './lib/api';
import type {
  Book,
  Category,
  PageRoute,
  PublicSettings,
  UserDashboardData,
  UserProfile,
} from './types';

const DEFAULT_SETTINGS: PublicSettings = {
  siteName: 'Digital Books Library',
  currency: 'PKR',
  subscriptionFeePkr: 500,
  subscriptionDurationDays: 30,
  jazzcashTitle: '',
  jazzcashNumber: '',
  easypaisaTitle: '',
  easypaisaNumber: '',
  bankName: '',
  bankAccountTitle: '',
  bankAccountNumber: '',
  bankIban: '',
  supportEmail: '',
  supportWhatsapp: '',
};

export default function App() {
  const [route, setRoute] = useState<PageRoute>('home');
  const [selectedBookId, setSelectedBookId] = useState<number | null>(null);
  const [catalogueSearch, setCatalogueSearch] = useState('');
  const [catalogueCategory, setCatalogueCategory] = useState('all');

  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<PublicSettings>(DEFAULT_SETTINGS);
  const [catalogLoading, setCatalogLoading] = useState(true);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [dashboard, setDashboard] = useState<UserDashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [postAuthRoute, setPostAuthRoute] = useState<PageRoute | null>(null);
  const [authRedirectReason, setAuthRedirectReason] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const [booksRes, catsRes, settingsRes] = await Promise.all([
        apiRequest<{ books?: Book[] }>('/api/books'),
        apiRequest<{ categories?: Category[] }>('/api/categories'),
        apiRequest<Partial<PublicSettings>>('/api/settings/public'),
      ]);
      setBooks(Array.isArray(booksRes?.books) ? booksRes.books : []);
      setCategories(Array.isArray(catsRes?.categories) ? catsRes.categories : []);
      setSettings({ ...DEFAULT_SETTINGS, ...(settingsRes || {}) });
    } catch (err) {
      console.error('Failed to load library catalog:', err);
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to load library catalogue.'
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadUserDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const data = await apiRequest<UserDashboardData>('/api/me', { authMode: 'user' });
      setUser(data.user);
      setDashboard(data);
    } catch {
      setDashboard(null);
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Listen to Firebase Auth state changes if user signed in via Google
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && !getMemoryUserToken()) {
        await loadUserDashboard();
      }
    });
    return () => unsub();
  }, [loadUserDashboard]);

  const navigate = (nextRoute: PageRoute) => {
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectBook = (bookId: number) => {
    setSelectedBookId(bookId);
    navigate('book-details');
  };

  const handleSearchCatalogue = (query: string, categorySlug = 'all') => {
    setCatalogueSearch(query);
    setCatalogueCategory(categorySlug);
    navigate('catalogue');
  };

  const handleAuthenticated = async (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    setAuthRedirectReason(null);
    await loadUserDashboard();

    if (postAuthRoute) {
      const target = postAuthRoute;
      setPostAuthRoute(null);
      navigate(target);
    } else {
      navigate('dashboard');
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', authMode: 'user' });
    } catch {
      // Ignore logout network error
    }
    setMemoryUserToken(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
    setUser(null);
    setDashboard(null);
    navigate('home');
  };

  const safeBooks = Array.isArray(books) ? books : [];
  const safeCategories = Array.isArray(categories) ? categories : [];
  const selectedBook = safeBooks.find((b) => b.id === selectedBookId) ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1C1917]">
      {route !== 'admin' && (
        <Navbar
          siteName={settings.siteName}
          currentRoute={route}
          onNavigate={navigate}
          user={user}
        />
      )}

      <main className="flex-1">
        {catalogError && route !== 'admin' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-md flex items-center justify-between gap-4 text-sm text-[#991B1B]">
              <span>{catalogError}</span>
              <button
                type="button"
                onClick={loadCatalog}
                className="px-3.5 py-1.5 text-xs font-medium rounded bg-[#991B1B] text-white whitespace-nowrap cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {route === 'home' && (
          <HomePage
            books={safeBooks}
            categories={safeCategories}
            settings={settings}
            loading={catalogLoading}
            onSelectBook={handleSelectBook}
            onSearchCatalogue={handleSearchCatalogue}
            onOpenSubscription={() => navigate('subscription')}
          />
        )}

        {(route === 'catalogue' || route === 'categories') && (
          <CataloguePage
            books={safeBooks}
            categories={safeCategories}
            initialSearch={catalogueSearch}
            initialCategory={catalogueCategory}
            focusCategoriesHeader={route === 'categories'}
            onSelectBook={handleSelectBook}
          />
        )}

        {route === 'book-details' && (
          <BookDetailsPage
            book={selectedBook}
            user={user}
            dashboard={dashboard}
            settings={settings}
            onBack={() => navigate('catalogue')}
            onRequireLogin={() => {
              setPostAuthRoute('book-details');
              setAuthRedirectReason(
                'Sign in or create an account to check your membership and download PDF editions.'
              );
              navigate('auth');
            }}
            onRequireSubscription={() => navigate('subscription')}
            onDownloadCompleted={() => {
              loadUserDashboard();
              loadCatalog();
            }}
          />
        )}

        {route === 'auth' && (
          <AuthPage
            onAuthenticated={handleAuthenticated}
            redirectReason={authRedirectReason}
          />
        )}

        {route === 'subscription' && (
          <SubscriptionPaymentPage
            settings={settings}
            user={user}
            dashboard={dashboard}
            onRequireLogin={() => {
              setPostAuthRoute('subscription');
              setAuthRedirectReason('Sign in or register to submit your monthly subscription payment.');
              navigate('auth');
            }}
            onPaymentSubmitted={loadUserDashboard}
            onOpenDashboard={() => navigate('dashboard')}
          />
        )}

        {route === 'dashboard' && (
          <UserDashboardPage
            dashboard={dashboard}
            settings={settings}
            loading={dashboardLoading}
            onRenewOrSubscribe={() => navigate('subscription')}
            onBrowseBooks={() => navigate('catalogue')}
            onSelectBook={handleSelectBook}
            onLogout={handleLogout}
          />
        )}

        {route === 'contact' && <ContactPage settings={settings} />}

        {route === 'admin' && (
          <AdminDashboardPage
            onExitAdmin={() => navigate('home')}
            onCatalogMutated={loadCatalog}
          />
        )}
      </main>

      {route !== 'admin' && (
        <footer className="bg-white border-t border-[#E5E2DC] mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#57534E]">
            <div>
              <p className="font-semibold text-[#1C1917]">{settings.siteName}</p>
              <p className="mt-1">
                Monthly Membership Rs. {settings.subscriptionFeePkr} · Protected PDF Editions
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => navigate('catalogue')}
                className="hover:text-[#1C1917] cursor-pointer"
              >
                All Books
              </button>
              <button
                type="button"
                onClick={() => navigate('subscription')}
                className="hover:text-[#1C1917] cursor-pointer"
              >
                Subscription
              </button>
              <button
                type="button"
                onClick={() => navigate('contact')}
                className="hover:text-[#1C1917] cursor-pointer"
              >
                Contact Us
              </button>
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="text-[#0F5132] font-medium hover:underline cursor-pointer"
              >
                Administrator Portal
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
