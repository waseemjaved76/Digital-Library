import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  BookOpen,
  CreditCard,
  Download,
  FileText,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest, setMemoryAdminToken } from '../lib/api';
import type {
  AdminDownloadRecord,
  AdminPaymentRecord,
  AdminProfile,
  AdminStats,
  AdminSubscriptionRecord,
  AdminUserSummary,
  AuditLogRecord,
  Book,
  Category,
  ContactMessageRecord,
  PublicSettings,
} from '../types';
import { ReceiptPreviewModal } from './ReceiptPreviewModal';

type AdminSection =
  | 'overview'
  | 'payments'
  | 'books'
  | 'users'
  | 'subscriptions'
  | 'downloads'
  | 'audit'
  | 'settings';

interface AdminDashboardPageProps {
  onExitAdmin: () => void;
  onCatalogMutated: () => void;
}

export function AdminDashboardPage({
  onExitAdmin,
  onCatalogMutated,
}: AdminDashboardPageProps) {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [authStatus, setAuthStatus] = useState<{
    canClaimFirstAdmin: boolean;
    passcodeConfigured: boolean;
  } | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Admin Login / Claim state
  const [authTab, setAuthTab] = useState<'login' | 'claim'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [claimName, setClaimName] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard state
  const [section, setSection] = useState<AdminSection>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>(
    'all'
  );
  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminSubscriptionRecord[]>([]);
  const [downloads, setDownloads] = useState<AdminDownloadRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessageRecord[]>([]);
  const [settingsForm, setSettingsForm] = useState<PublicSettings | null>(null);

  const [actionBanner, setActionBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewReceiptId, setPreviewReceiptId] = useState<number | null>(null);

  // Reject payment modal state
  const [rejectingPaymentId, setRejectingPaymentId] = useState<number | null>(null);
  const [rejectRemarks, setRejectRemarks] = useState('');

  // Book upload / edit modal state
  const [showBookModal, setShowBookModal] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookPublisher, setBookPublisher] = useState('');
  const [bookYear, setBookYear] = useState('2025');
  const [bookCategoryId, setBookCategoryId] = useState('');
  const [bookLanguage, setBookLanguage] = useState('English');
  const [bookPages, setBookPages] = useState('240');
  const [bookShortDesc, setBookShortDesc] = useState('');
  const [bookFullDesc, setBookFullDesc] = useState('');
  const [bookPublished, setBookPublished] = useState(true);
  const [bookFeatured, setBookFeatured] = useState(false);
  const [bookPopular, setBookPopular] = useState(false);
  const [bookCoverFile, setBookCoverFile] = useState<File | null>(null);
  const [bookPdfFile, setBookPdfFile] = useState<File | null>(null);
  const [savingBook, setSavingBook] = useState(false);

  // New Category form
  const [newCategoryName, setNewCategoryName] = useState('');

  const loadAllAdminData = useCallback(async () => {
    try {
      const [
        statsRes,
        paymentsRes,
        booksRes,
        catsRes,
        usersRes,
        subsRes,
        dlRes,
        auditRes,
        settingsRes,
      ] = await Promise.all([
        apiRequest<{ stats: AdminStats }>('/api/admin/stats', { authMode: 'admin' }),
        apiRequest<{ payments: AdminPaymentRecord[] }>('/api/admin/payments', {
          authMode: 'admin',
        }),
        apiRequest<{ books: Book[] }>('/api/admin/books', { authMode: 'admin' }),
        apiRequest<{ categories: Category[] }>('/api/categories'),
        apiRequest<{ users: AdminUserSummary[] }>('/api/admin/users', { authMode: 'admin' }),
        apiRequest<{ subscriptions: AdminSubscriptionRecord[] }>('/api/admin/subscriptions', {
          authMode: 'admin',
        }),
        apiRequest<{ downloads: AdminDownloadRecord[] }>('/api/admin/downloads', {
          authMode: 'admin',
        }),
        apiRequest<{ auditLogs: AuditLogRecord[]; contactMessages: ContactMessageRecord[] }>(
          '/api/admin/audit-logs',
          { authMode: 'admin' }
        ),
        apiRequest<PublicSettings>('/api/settings/public'),
      ]);

      setStats(statsRes?.stats ?? null);
      setPayments(Array.isArray(paymentsRes?.payments) ? paymentsRes.payments : []);
      setBooks(Array.isArray(booksRes?.books) ? booksRes.books : []);
      setCategories(Array.isArray(catsRes?.categories) ? catsRes.categories : []);
      setUsers(Array.isArray(usersRes?.users) ? usersRes.users : []);
      setSubscriptions(Array.isArray(subsRes?.subscriptions) ? subsRes.subscriptions : []);
      setDownloads(Array.isArray(dlRes?.downloads) ? dlRes.downloads : []);
      setAuditLogs(Array.isArray(auditRes?.auditLogs) ? auditRes.auditLogs : []);
      setContactMessages(
        Array.isArray(auditRes?.contactMessages) ? auditRes.contactMessages : []
      );
      if (settingsRes && typeof settingsRes.siteName === 'string') {
        setSettingsForm(settingsRes);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load admin data.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const status = await apiRequest<{
          canClaimFirstAdmin: boolean;
          passcodeConfigured: boolean;
        }>('/api/admin/auth/status');
        if (!active) return;
        setAuthStatus(status);
        if (status.canClaimFirstAdmin) {
          setAuthTab('claim');
        }

        // Check if current in-memory/Firebase user is already an authorized admin
        try {
          const me = await apiRequest<{ admin: AdminProfile }>('/api/admin/me', {
            authMode: 'admin',
          });
          if (active && me.admin) {
            setAdmin(me.admin);
          }
        } catch {
          // Not authenticated as admin yet
        }
      } catch {
        // Ignore
      } finally {
        if (active) setCheckingAuth(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (admin) {
      loadAllAdminData();
    }
  }, [admin, loadAllAdminData]);

  const handleAdminLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await apiRequest<{ token: string; admin: AdminProfile }>(
        '/api/admin/auth/login',
        {
          method: 'POST',
          body: { email: loginEmail, password: loginPassword },
        }
      );
      setMemoryAdminToken(res.token);
      setAdmin(res.admin);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Administrator login failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminClaim = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (claimPassword !== claimConfirm) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await apiRequest<{ token: string; admin: AdminProfile }>(
        '/api/admin/auth/claim',
        {
          method: 'POST',
          body: {
            fullName: claimName,
            email: claimEmail,
            password: claimPassword,
            confirmPassword: claimConfirm,
          },
        }
      );
      setMemoryAdminToken(res.token);
      setAdmin(res.admin);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to claim administrator account.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminGoogleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await cred.user.getIdToken();
      setMemoryAdminToken(null);
      const me = await apiRequest<{ admin: AdminProfile }>('/api/admin/me', {
        authMode: 'admin',
      });
      setAdmin(me.admin);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'This Google account is not registered as an administrator.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAdminLogout = async () => {
    setMemoryAdminToken(null);
    setAdmin(null);
    onExitAdmin();
  };

  const handleApprovePayment = async (paymentId: number) => {
    setActionBanner(null);
    setActionError(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/payments/${paymentId}/approve`,
        {
          method: 'POST',
          authMode: 'admin',
        }
      );
      setActionBanner(res.message);
      await loadAllAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Approval failed.');
    }
  };

  const handleRejectPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectingPaymentId) return;
    setActionBanner(null);
    setActionError(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/payments/${rejectingPaymentId}/reject`,
        {
          method: 'POST',
          body: { remarks: rejectRemarks },
          authMode: 'admin',
        }
      );
      setRejectingPaymentId(null);
      setRejectRemarks('');
      setActionBanner(res.message);
      await loadAllAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Rejection failed.');
    }
  };

  const openAddBookModal = () => {
    setEditingBook(null);
    setBookTitle('');
    setBookAuthor('');
    setBookPublisher('');
    setBookYear(String(new Date().getFullYear()));
    setBookCategoryId(categories[0] ? String(categories[0].id) : '');
    setBookLanguage('English');
    setBookPages('240');
    setBookShortDesc('');
    setBookFullDesc('');
    setBookPublished(true);
    setBookFeatured(false);
    setBookPopular(false);
    setBookCoverFile(null);
    setBookPdfFile(null);
    setShowBookModal(true);
  };

  const openEditBookModal = (book: Book) => {
    setEditingBook(book);
    setBookTitle(book.title);
    setBookAuthor(book.author);
    setBookPublisher(book.publisher);
    setBookYear(String(book.publicationYear));
    setBookCategoryId(String(book.categoryId));
    setBookLanguage(book.language);
    setBookPages(String(book.pages));
    setBookShortDesc(book.shortDescription);
    setBookFullDesc(book.fullDescription);
    setBookPublished(book.isPublished);
    setBookFeatured(book.isFeatured);
    setBookPopular(book.isPopular);
    setBookCoverFile(null);
    setBookPdfFile(null);
    setShowBookModal(true);
  };

  const handleSaveBook = async (e: FormEvent) => {
    e.preventDefault();
    setActionBanner(null);
    setActionError(null);

    if (!editingBook && !bookPdfFile) {
      setActionError('Please upload a PDF file for the new book.');
      return;
    }

    const formData = new FormData();
    formData.append('title', bookTitle);
    formData.append('author', bookAuthor);
    formData.append('publisher', bookPublisher);
    formData.append('publicationYear', bookYear);
    formData.append('categoryId', bookCategoryId);
    formData.append('language', bookLanguage);
    formData.append('pages', bookPages);
    formData.append('shortDescription', bookShortDesc);
    formData.append('fullDescription', bookFullDesc || bookShortDesc);
    formData.append('isPublished', String(bookPublished));
    formData.append('isFeatured', String(bookFeatured));
    formData.append('isPopular', String(bookPopular));
    if (bookCoverFile) formData.append('cover', bookCoverFile);
    if (bookPdfFile) formData.append('pdf', bookPdfFile);

    setSavingBook(true);
    try {
      if (editingBook) {
        await apiRequest(`/api/admin/books/${editingBook.id}`, {
          method: 'PUT',
          formData,
          authMode: 'admin',
        });
        setActionBanner(`Updated "${bookTitle}".`);
      } else {
        await apiRequest('/api/admin/books', {
          method: 'POST',
          formData,
          authMode: 'admin',
        });
        setActionBanner(`Added "${bookTitle}" to library catalogue.`);
      }
      setShowBookModal(false);
      await loadAllAdminData();
      onCatalogMutated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save book.');
    } finally {
      setSavingBook(false);
    }
  };

  const handleToggleBookFlag = async (
    book: Book,
    field: 'isPublished' | 'isFeatured' | 'isPopular'
  ) => {
    setActionError(null);
    try {
      await apiRequest(`/api/admin/books/${book.id}/flags`, {
        method: 'PATCH',
        body: { [field]: !book[field] },
        authMode: 'admin',
      });
      await loadAllAdminData();
      onCatalogMutated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update book flags.');
    }
  };

  const handleDeleteBook = async (book: Book) => {
    setActionError(null);
    setActionBanner(null);
    try {
      await apiRequest(`/api/admin/books/${book.id}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      setActionBanner(`Deleted "${book.title}".`);
      await loadAllAdminData();
      onCatalogMutated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete book.');
    }
  };

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    setActionError(null);
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: { name: newCategoryName.trim() },
        authMode: 'admin',
      });
      setNewCategoryName('');
      setActionBanner('Category created.');
      await loadAllAdminData();
      onCatalogMutated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not create category.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    setActionError(null);
    setActionBanner(null);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: settingsForm,
        authMode: 'admin',
      });
      setActionBanner('Website settings updated successfully.');
      await loadAllAdminData();
      onCatalogMutated();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save website settings.');
    }
  };

  if (checkingAuth) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="h-64 bg-white border border-[#E5E2DC] rounded-lg animate-pulse" />
      </div>
    );
  }

  // Admin Login / First-Run Claim Gate
  if (!admin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 sm:py-16">
        <div className="bg-white border border-[#E5E2DC] rounded-lg p-7 sm:p-9">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-medium text-[#0F5132] mb-1">Administrator Portal</p>
              <h1 className="font-display text-2xl font-semibold text-[#1C1917]">
                {authTab === 'claim' ? 'Claim Initial Admin Account' : 'Administrator Sign In'}
              </h1>
            </div>
            <button
              type="button"
              onClick={onExitAdmin}
              className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Back to Library
            </button>
          </div>

          {authStatus?.canClaimFirstAdmin && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3F1EC] rounded-lg border border-[#E5E2DC] mb-6">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('claim');
                  setAuthError(null);
                }}
                className={`py-2 text-xs font-medium rounded-md cursor-pointer ${
                  authTab === 'claim' ? 'bg-white text-[#1C1917] shadow-xs' : 'text-[#57534E]'
                }`}
              >
                First-Run Setup
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login');
                  setAuthError(null);
                }}
                className={`py-2 text-xs font-medium rounded-md cursor-pointer ${
                  authTab === 'login' ? 'bg-white text-[#1C1917] shadow-xs' : 'text-[#57534E]'
                }`}
              >
                Admin Login
              </button>
            </div>
          )}

          {authError && (
            <div className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-sm text-[#991B1B]">
              {authError}
            </div>
          )}

          {authTab === 'claim' && authStatus?.canClaimFirstAdmin ? (
            <form onSubmit={handleAdminClaim} className="space-y-4">
              <p className="text-xs text-[#57534E] leading-relaxed">
                No administrator password has been claimed yet. Set up your primary administrator credentials below (this one-time form locks automatically after setup).
              </p>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Administrator Full Name
                </label>
                <input
                  type="text"
                  required
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={claimEmail}
                  onChange={(e) => setClaimEmail(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  value={claimConfirm}
                  onChange={(e) => setClaimConfirm(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] cursor-pointer"
              >
                {authBusy ? 'Creating Admin...' : 'Claim Administrator Account'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Administrator Email
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  {authStatus?.passcodeConfigured ? 'Admin Passcode / Password' : 'Password'}
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full h-11 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] cursor-pointer"
              >
                {authBusy ? 'Verifying...' : 'Sign In to Admin Dashboard'}
              </button>
            </form>
          )}

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#E5E2DC]" />
            <span className="text-xs text-[#78716C]">or</span>
            <div className="h-px flex-1 bg-[#E5E2DC]" />
          </div>

          <button
            type="button"
            onClick={handleAdminGoogleSignIn}
            disabled={authBusy}
            className="w-full h-10 text-sm font-medium rounded-md border border-[#D6D3CD] bg-white text-[#1C1917] hover:bg-[#FAF9F6] cursor-pointer"
          >
            Sign in with Google Admin Account
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'payments', label: 'Payment Management', icon: CreditCard },
    { id: 'books', label: 'Book Management', icon: BookOpen },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'subscriptions', label: 'Subscriptions', icon: ShieldCheck },
    { id: 'downloads', label: 'Download History', icon: Download },
    { id: 'audit', label: 'Audit Logs & Inbox', icon: FileText },
    { id: 'settings', label: 'Website Settings', icon: Settings },
  ];

  const filteredPayments =
    paymentFilter === 'all' ? payments : payments.filter((p) => p.status === paymentFilter);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FAF9F6] flex flex-col lg:flex-row">
      {/* Admin Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E5E2DC] flex flex-col justify-between">
        <div className="p-4">
          <div className="px-3 py-2 mb-3 border-b border-[#E5E2DC]">
            <p className="text-xs font-medium text-[#0F5132]">Administrator Console</p>
            <p className="text-sm font-semibold text-[#1C1917] truncate mt-0.5">
              {admin.fullName}
            </p>
            <p className="text-xs text-[#57534E] truncate">{admin.email}</p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F5132] text-white'
                      : 'text-[#57534E] hover:bg-[#F3F1EC] hover:text-[#1C1917]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                  {item.id === 'payments' && (stats?.pendingPayments ?? 0) > 0 && (
                    <span
                      className={`ml-auto font-mono-tabular text-xs ${
                        active ? 'text-white' : 'text-[#92400E] font-semibold'
                      }`}
                    >
                      ({stats?.pendingPayments})
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-[#E5E2DC] space-y-2">
          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full px-3 py-2 text-xs font-medium text-left text-[#57534E] hover:text-[#1C1917] rounded-md hover:bg-[#FAF9F6] cursor-pointer"
          >
            Return to Public Storefront
          </button>
          <button
            type="button"
            onClick={handleAdminLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#991B1B] rounded-md hover:bg-[#FEF2F2] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out Admin
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E5E2DC] mb-6">
          <div>
            <p className="text-xs text-[#57534E]">
              Admin / {navItems.find((n) => n.id === section)?.label}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#1C1917] mt-0.5">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
          </div>

          {section === 'books' && (
            <button
              type="button"
              onClick={openAddBookModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              Add New Book
            </button>
          )}
        </div>

        {actionBanner && (
          <div className="mb-5 p-3.5 bg-[#ECFDF5] border border-[#A7F3D0] rounded-md text-sm text-[#065F46] flex items-center justify-between gap-3">
            <span>{actionBanner}</span>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {actionError && (
          <div className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-sm text-[#991B1B] flex items-center justify-between gap-3">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 1. OVERVIEW */}
        {section === 'overview' && stats && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
                <p className="text-xs text-[#57534E]">Total Registered Users</p>
                <p className="mt-1.5 text-2xl font-semibold font-mono-tabular text-[#1C1917]">
                  {stats.totalUsers}
                </p>
              </div>
              <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
                <p className="text-xs text-[#57534E]">Total Books</p>
                <p className="mt-1.5 text-2xl font-semibold font-mono-tabular text-[#1C1917]">
                  {stats.totalBooks}
                </p>
              </div>
              <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
                <p className="text-xs text-[#57534E]">Active Subscriptions</p>
                <p className="mt-1.5 text-2xl font-semibold font-mono-tabular text-[#065F46]">
                  {stats.activeSubscriptions}
                </p>
              </div>
              <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
                <p className="text-xs text-[#57534E]">Expired Subscriptions</p>
                <p className="mt-1.5 text-2xl font-semibold font-mono-tabular text-[#57534E]">
                  {stats.expiredSubscriptions}
                </p>
              </div>
              <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
                <p className="text-xs text-[#57534E]">Pending Payment Requests</p>
                <p className="mt-1.5 text-2xl font-semibold font-mono-tabular text-[#92400E]">
                  {stats.pendingPayments}
                </p>
              </div>
              <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
                <p className="text-xs text-[#57534E]">Approved Payments</p>
                <p className="mt-1.5 text-2xl font-semibold font-mono-tabular text-[#065F46]">
                  {stats.approvedPayments}
                </p>
              </div>
              <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
                <p className="text-xs text-[#57534E]">Rejected Payments</p>
                <p className="mt-1.5 text-2xl font-semibold font-mono-tabular text-[#991B1B]">
                  {stats.rejectedPayments}
                </p>
              </div>
              <div className="bg-white border border-[#E5E2DC] rounded-lg p-5">
                <p className="text-xs text-[#57534E]">Total Subscription Revenue</p>
                <p className="mt-1.5 text-2xl font-semibold font-mono-tabular text-[#1C1917]">
                  Rs. {stats.totalRevenuePkr.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5E2DC] flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[#1C1917]">
                  Pending Verification Queue
                </h2>
                <button
                  type="button"
                  onClick={() => setSection('payments')}
                  className="text-xs font-medium text-[#0F5132] hover:underline cursor-pointer"
                >
                  Open Payment Management
                </button>
              </div>
              {payments.filter((p) => p.status === 'pending').length === 0 ? (
                <div className="p-6 text-sm text-[#57534E]">
                  No pending payment requests right now.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#FAF9F6] border-b border-[#E5E2DC] text-xs text-[#57534E]">
                      <tr>
                        <th className="py-2.5 px-4 font-medium">User</th>
                        <th className="py-2.5 px-4 font-medium">Method</th>
                        <th className="py-2.5 px-4 font-medium">Transaction Ref</th>
                        <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                        <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E2DC]">
                      {payments
                        .filter((p) => p.status === 'pending')
                        .map((p) => (
                          <tr key={p.id} className="hover:bg-[#FAF9F6]">
                            <td className="py-3 px-4">
                              <p className="font-medium text-[#1C1917]">{p.userName}</p>
                              <p className="text-xs text-[#57534E]">{p.userEmail}</p>
                            </td>
                            <td className="py-3 px-4 text-[#1C1917]">{p.paymentMethod}</td>
                            <td className="py-3 px-4 font-mono-tabular text-xs">
                              {p.transactionRef}
                            </td>
                            <td className="py-3 px-4 font-mono-tabular text-right">
                              Rs. {p.amountPkr}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setPreviewReceiptId(p.id)}
                                className="px-2.5 py-1 text-xs font-medium border border-[#D6D3CD] rounded cursor-pointer"
                              >
                                Receipt
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApprovePayment(p.id)}
                                className="px-2.5 py-1 text-xs font-medium bg-[#0F5132] text-white rounded cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectingPaymentId(p.id)}
                                className="px-2.5 py-1 text-xs font-medium bg-[#991B1B] text-white rounded cursor-pointer"
                              >
                                Reject
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. PAYMENT MANAGEMENT */}
        {section === 'payments' && (
          <div className="space-y-4">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F3F1EC] rounded-lg border border-[#E5E2DC]">
              {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPaymentFilter(st)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                    paymentFilter === st ? 'bg-white text-[#1C1917] shadow-xs' : 'text-[#57534E]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
              {filteredPayments.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#57534E]">
                  No payment records match this filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#FAF9F6] border-b border-[#E5E2DC] text-xs text-[#57534E]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Member</th>
                        <th className="py-3 px-4 font-medium">Method &amp; Ref</th>
                        <th className="py-3 px-4 font-medium">Payment Date</th>
                        <th className="py-3 px-4 font-medium text-right">Amount</th>
                        <th className="py-3 px-4 font-medium">Status &amp; Reviewer</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E2DC]">
                      {filteredPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FAF9F6]">
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#1C1917]">{p.userName}</p>
                            <p className="text-xs text-[#57534E]">{p.userEmail}</p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#1C1917]">{p.paymentMethod}</p>
                            <p className="font-mono-tabular text-xs text-[#57534E]">
                              {p.transactionRef}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-xs text-[#57534E]">
                            {p.paymentDate}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-right font-medium">
                            Rs. {p.amountPkr}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-xs font-medium capitalize ${
                                p.status === 'approved'
                                  ? 'text-[#065F46]'
                                  : p.status === 'rejected'
                                  ? 'text-[#991B1B]'
                                  : 'text-[#92400E]'
                              }`}
                            >
                              {p.status}
                            </span>
                            {p.reviewedByAdminEmail && (
                              <p className="text-xs text-[#78716C] mt-0.5">
                                By {p.reviewedByAdminEmail}
                              </p>
                            )}
                            {p.adminRemarks && (
                              <p className="text-xs text-[#991B1B] mt-0.5">{p.adminRemarks}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setPreviewReceiptId(p.id)}
                              className="px-2.5 py-1 text-xs font-medium border border-[#D6D3CD] rounded hover:bg-[#FAF9F6] cursor-pointer"
                            >
                              View Receipt
                            </button>
                            {p.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleApprovePayment(p.id)}
                                  className="px-2.5 py-1 text-xs font-medium bg-[#0F5132] text-white rounded hover:bg-[#0B3D26] cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRejectingPaymentId(p.id)}
                                  className="px-2.5 py-1 text-xs font-medium bg-[#991B1B] text-white rounded hover:bg-[#7F1D1D] cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 3. BOOK MANAGEMENT */}
        {section === 'books' && (
          <div className="space-y-6">
            {/* Add Category inline bar */}
            <form
              onSubmit={handleCreateCategory}
              className="bg-white border border-[#E5E2DC] rounded-lg p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <span className="text-xs font-medium text-[#57534E] whitespace-nowrap">
                New Category:
              </span>
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Constitutional Law"
                className="flex-1 h-9 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
              />
              <button
                type="submit"
                className="h-9 px-4 text-xs font-medium rounded-md border border-[#1C1917] text-[#1C1917] hover:bg-[#1C1917] hover:text-white cursor-pointer whitespace-nowrap"
              >
                Add Category
              </button>
            </form>

            <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF9F6] border-b border-[#E5E2DC] text-xs text-[#57534E]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Title &amp; Author</th>
                      <th className="py-3 px-4 font-medium">Category</th>
                      <th className="py-3 px-4 font-medium">Visibility &amp; Placement</th>
                      <th className="py-3 px-4 font-medium text-right">Downloads</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E2DC]">
                    {books.map((b) => (
                      <tr key={b.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#1C1917]">
                            {b.title}
                            {b.isSample && (
                              <span className="ml-2 text-[11px] font-normal text-[#78716C]">
                                (Sample)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[#57534E]">
                            {b.author} · {b.publicationYear} · {b.pages}p
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-[#57534E]">{b.categoryName}</td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleBookFlag(b, 'isPublished')}
                              className={`px-2 py-0.5 text-xs rounded border cursor-pointer ${
                                b.isPublished
                                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                                  : 'bg-[#FAF9F6] border-[#D6D3CD] text-[#57534E]'
                              }`}
                            >
                              {b.isPublished ? 'Published' : 'Unpublished'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBookFlag(b, 'isFeatured')}
                              className={`px-2 py-0.5 text-xs rounded border cursor-pointer ${
                                b.isFeatured
                                  ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                                  : 'bg-[#FAF9F6] border-[#D6D3CD] text-[#78716C]'
                              }`}
                            >
                              Featured
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBookFlag(b, 'isPopular')}
                              className={`px-2 py-0.5 text-xs rounded border cursor-pointer ${
                                b.isPopular
                                  ? 'bg-[#F3F1EC] border-[#1C1917] text-[#1C1917]'
                                  : 'bg-[#FAF9F6] border-[#D6D3CD] text-[#78716C]'
                              }`}
                            >
                              Popular
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-right">
                          {b.downloadCount}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => openEditBookModal(b)}
                            className="px-2.5 py-1 text-xs font-medium border border-[#D6D3CD] rounded hover:bg-[#FAF9F6] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBook(b)}
                            className="inline-flex items-center px-2 py-1 text-xs font-medium text-[#991B1B] hover:bg-[#FEF2F2] rounded cursor-pointer"
                            aria-label={`Delete ${b.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 4. USER MANAGEMENT */}
        {section === 'users' && (
          <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FAF9F6] border-b border-[#E5E2DC] text-xs text-[#57534E]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Full Name</th>
                    <th className="py-3 px-4 font-medium">Email &amp; Mobile</th>
                    <th className="py-3 px-4 font-medium">Subscription</th>
                    <th className="py-3 px-4 font-medium">Expiry</th>
                    <th className="py-3 px-4 font-medium text-right">Downloads</th>
                    <th className="py-3 px-4 font-medium text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2DC]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4 font-medium text-[#1C1917]">{u.fullName}</td>
                      <td className="py-3 px-4">
                        <p className="text-[#1C1917]">{u.email}</p>
                        <p className="text-xs font-mono-tabular text-[#57534E]">
                          {u.mobileNumber || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-4 capitalize text-xs font-medium">
                        <span
                          className={
                            u.subscriptionStatus === 'active'
                              ? 'text-[#065F46]'
                              : u.subscriptionStatus === 'expired'
                              ? 'text-[#991B1B]'
                              : 'text-[#57534E]'
                          }
                        >
                          {u.subscriptionStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[#57534E]">
                        {u.subscriptionExpiresAt
                          ? new Date(u.subscriptionExpiresAt).toLocaleDateString()
                          : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-right">{u.downloadCount}</td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-right text-[#57534E]">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 5. SUBSCRIPTION MANAGEMENT */}
        {section === 'subscriptions' && (
          <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
            {subscriptions.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#57534E]">
                No subscriptions activated yet. Approve a pending payment to activate a 30-day membership.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF9F6] border-b border-[#E5E2DC] text-xs text-[#57534E]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Member</th>
                      <th className="py-3 px-4 font-medium">Plan</th>
                      <th className="py-3 px-4 font-medium text-right">Amount</th>
                      <th className="py-3 px-4 font-medium">Starts</th>
                      <th className="py-3 px-4 font-medium">Expires</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E2DC]">
                    {subscriptions.map((s) => (
                      <tr key={s.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#1C1917]">{s.userName}</p>
                          <p className="text-xs text-[#57534E]">{s.userEmail}</p>
                        </td>
                        <td className="py-3 px-4">{s.planName}</td>
                        <td className="py-3 px-4 font-mono-tabular text-right">
                          Rs. {s.amountPkr}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-[#57534E]">
                          {new Date(s.startsAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-[#57534E]">
                          {new Date(s.expiresAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 capitalize text-xs font-medium">
                          <span
                            className={
                              s.status === 'active' ? 'text-[#065F46]' : 'text-[#991B1B]'
                            }
                          >
                            {s.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 6. DOWNLOAD HISTORY */}
        {section === 'downloads' && (
          <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
            {downloads.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#57534E]">
                No protected PDF downloads recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF9F6] border-b border-[#E5E2DC] text-xs text-[#57534E]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Member</th>
                      <th className="py-3 px-4 font-medium">Book</th>
                      <th className="py-3 px-4 font-medium">IP Address</th>
                      <th className="py-3 px-4 font-medium text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E2DC]">
                    {downloads.map((d) => (
                      <tr key={d.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-3 px-4">
                          <p className="font-medium text-[#1C1917]">{d.userName}</p>
                          <p className="text-xs text-[#57534E]">{d.userEmail}</p>
                        </td>
                        <td className="py-3 px-4 font-medium text-[#1C1917]">{d.bookTitle}</td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-[#57534E]">
                          {d.ipAddress || '—'}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs text-right text-[#57534E]">
                          {new Date(d.downloadedAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 7. AUDIT LOGS & CONTACT INBOX */}
        {section === 'audit' && (
          <div className="space-y-8">
            <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5E2DC]">
                <h2 className="font-display text-lg font-semibold text-[#1C1917]">
                  Administrator Activity Audit Log
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FAF9F6] border-b border-[#E5E2DC] text-xs text-[#57534E]">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Admin</th>
                      <th className="py-2.5 px-4 font-medium">Action</th>
                      <th className="py-2.5 px-4 font-medium">Details</th>
                      <th className="py-2.5 px-4 font-medium text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E2DC]">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-[#FAF9F6]">
                        <td className="py-2.5 px-4 text-xs text-[#57534E]">{log.adminEmail}</td>
                        <td className="py-2.5 px-4 font-mono-tabular text-xs font-medium text-[#1C1917]">
                          {log.action}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-[#292524]">
                          {log.details || `${log.targetType} #${log.targetId}`}
                        </td>
                        <td className="py-2.5 px-4 font-mono-tabular text-xs text-right text-[#57534E]">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-[#E5E2DC] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E5E2DC]">
                <h2 className="font-display text-lg font-semibold text-[#1C1917]">
                  Contact Us Messages
                </h2>
              </div>
              {contactMessages.length === 0 ? (
                <div className="p-6 text-sm text-[#57534E]">No contact messages received yet.</div>
              ) : (
                <div className="divide-y divide-[#E5E2DC]">
                  {contactMessages.map((m) => (
                    <div key={m.id} className="p-4">
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-sm font-semibold text-[#1C1917]">
                          {m.subject} — <span className="font-normal">{m.name} ({m.email})</span>
                        </p>
                        <span className="font-mono-tabular text-xs text-[#78716C]">
                          {new Date(m.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-[#57534E]">{m.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 8. WEBSITE SETTINGS */}
        {section === 'settings' && settingsForm && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-[#E5E2DC] rounded-lg p-6 max-w-3xl space-y-6"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Website Name
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.siteName}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, siteName: e.target.value })
                  }
                  className="w-full h-10 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Subscription Fee (PKR)
                </label>
                <input
                  type="number"
                  required
                  min={50}
                  value={settingsForm.subscriptionFeePkr}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      subscriptionFeePkr: Number(e.target.value),
                    })
                  }
                  className="w-full h-10 px-3 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={settingsForm.subscriptionDurationDays}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      subscriptionDurationDays: Number(e.target.value),
                    })
                  }
                  className="w-full h-10 px-3 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E5E2DC]">
              <h3 className="font-display text-base font-semibold text-[#1C1917] mb-3">
                JazzCash Account Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="JazzCash Account Title"
                  value={settingsForm.jazzcashTitle}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, jazzcashTitle: e.target.value })
                  }
                  className="h-10 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
                <input
                  type="text"
                  placeholder="JazzCash Mobile Number (e.g. 0300-XXXXXXX)"
                  value={settingsForm.jazzcashNumber}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, jazzcashNumber: e.target.value })
                  }
                  className="h-10 px-3 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E5E2DC]">
              <h3 className="font-display text-base font-semibold text-[#1C1917] mb-3">
                Easypaisa Account Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Easypaisa Account Title"
                  value={settingsForm.easypaisaTitle}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, easypaisaTitle: e.target.value })
                  }
                  className="h-10 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
                <input
                  type="text"
                  placeholder="Easypaisa Mobile Number"
                  value={settingsForm.easypaisaNumber}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, easypaisaNumber: e.target.value })
                  }
                  className="h-10 px-3 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E5E2DC]">
              <h3 className="font-display text-base font-semibold text-[#1C1917] mb-3">
                Bank Transfer Account Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  placeholder="Bank Name"
                  value={settingsForm.bankName}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, bankName: e.target.value })
                  }
                  className="h-10 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
                <input
                  type="text"
                  placeholder="Account Title"
                  value={settingsForm.bankAccountTitle}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, bankAccountTitle: e.target.value })
                  }
                  className="h-10 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
                <input
                  type="text"
                  placeholder="Account Number"
                  value={settingsForm.bankAccountNumber}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, bankAccountNumber: e.target.value })
                  }
                  className="h-10 px-3 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
                <input
                  type="text"
                  placeholder="IBAN (PK...)"
                  value={settingsForm.bankIban}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, bankIban: e.target.value })
                  }
                  className="h-10 px-3 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E5E2DC]">
              <h3 className="font-display text-base font-semibold text-[#1C1917] mb-3">
                Support Contact
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="email"
                  placeholder="Support Email"
                  value={settingsForm.supportEmail}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, supportEmail: e.target.value })
                  }
                  className="h-10 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
                <input
                  type="text"
                  placeholder="WhatsApp Support Number"
                  value={settingsForm.supportWhatsapp}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, supportWhatsapp: e.target.value })
                  }
                  className="h-10 px-3 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
            </div>

            <button
              type="submit"
              className="px-6 py-2.5 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] cursor-pointer"
            >
              Save Website Settings
            </button>
          </form>
        )}
      </div>

      {/* Receipt Inspection Modal */}
      <ReceiptPreviewModal
        paymentId={previewReceiptId}
        authMode="admin"
        onClose={() => setPreviewReceiptId(null)}
      />

      {/* Reject Payment Modal */}
      {rejectingPaymentId && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <form
            onSubmit={handleRejectPayment}
            className="bg-white border border-[#E5E2DC] rounded-lg max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#1C1917]">
                Reject Payment #{rejectingPaymentId}
              </h3>
              <button
                type="button"
                onClick={() => setRejectingPaymentId(null)}
                className="text-[#57534E] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                Rejection Remarks (visible to member)
              </label>
              <textarea
                rows={3}
                required
                value={rejectRemarks}
                onChange={(e) => setRejectRemarks(e.target.value)}
                placeholder="e.g. Transaction reference ID could not be matched in statement."
                className="w-full p-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingPaymentId(null)}
                className="px-4 py-2 text-xs font-medium border border-[#D6D3CD] rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium bg-[#991B1B] text-white rounded-md cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Book Modal */}
      {showBookModal && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveBook}
            className="bg-white border border-[#E5E2DC] rounded-lg max-w-2xl w-full p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E2DC]">
              <h3 className="font-display text-xl font-semibold text-[#1C1917]">
                {editingBook ? `Edit "${editingBook.title}"` : 'Upload New PDF Book'}
              </h3>
              <button
                type="button"
                onClick={() => setShowBookModal(false)}
                className="text-[#57534E] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Book Title
                </label>
                <input
                  type="text"
                  required
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  className="w-full h-9 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Author
                </label>
                <input
                  type="text"
                  required
                  value={bookAuthor}
                  onChange={(e) => setBookAuthor(e.target.value)}
                  className="w-full h-9 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Publisher
                </label>
                <input
                  type="text"
                  required
                  value={bookPublisher}
                  onChange={(e) => setBookPublisher(e.target.value)}
                  className="w-full h-9 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Publication Year
                </label>
                <input
                  type="number"
                  required
                  value={bookYear}
                  onChange={(e) => setBookYear(e.target.value)}
                  className="w-full h-9 px-3 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Category
                </label>
                <select
                  required
                  value={bookCategoryId}
                  onChange={(e) => setBookCategoryId(e.target.value)}
                  className="w-full h-9 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Language
                  </label>
                  <input
                    type="text"
                    required
                    value={bookLanguage}
                    onChange={(e) => setBookLanguage(e.target.value)}
                    className="w-full h-9 px-3 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917] mb-1">
                    Pages
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={bookPages}
                    onChange={(e) => setBookPages(e.target.value)}
                    className="w-full h-9 px-3 text-sm font-mono-tabular bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Short Description
              </label>
              <textarea
                rows={2}
                required
                value={bookShortDesc}
                onChange={(e) => setBookShortDesc(e.target.value)}
                className="w-full p-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1">
                Full Synopsis (optional)
              </label>
              <textarea
                rows={3}
                value={bookFullDesc}
                onChange={(e) => setBookFullDesc(e.target.value)}
                className="w-full p-2.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  Cover Image (JPG, PNG, WEBP — optional)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setBookCoverFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-[#57534E]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1">
                  PDF File {editingBook ? '(optional to replace)' : '(required)'}
                </label>
                <input
                  type="file"
                  accept="application/pdf"
                  required={!editingBook}
                  onChange={(e) => setBookPdfFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-[#57534E]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs text-[#1C1917]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookPublished}
                  onChange={(e) => setBookPublished(e.target.checked)}
                />
                Published in Catalogue
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookFeatured}
                  onChange={(e) => setBookFeatured(e.target.checked)}
                />
                Featured Book
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookPopular}
                  onChange={(e) => setBookPopular(e.target.checked)}
                />
                Popular Book
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#E5E2DC]">
              <button
                type="button"
                onClick={() => setShowBookModal(false)}
                className="px-4 py-2 text-xs font-medium border border-[#D6D3CD] rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingBook}
                className="px-5 py-2 text-xs font-medium bg-[#0F5132] text-white rounded-md hover:bg-[#0B3D26] cursor-pointer"
              >
                {savingBook ? 'Saving...' : editingBook ? 'Save Changes' : 'Upload Book'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
