export type PageRoute =
  | 'home'
  | 'catalogue'
  | 'categories'
  | 'book-details'
  | 'subscription'
  | 'auth'
  | 'dashboard'
  | 'contact'
  | 'admin';

export interface PublicSettings {
  siteName: string;
  currency: string;
  subscriptionFeePkr: number;
  subscriptionDurationDays: number;
  jazzcashTitle: string;
  jazzcashNumber: string;
  easypaisaTitle: string;
  easypaisaNumber: string;
  bankName: string;
  bankAccountTitle: string;
  bankAccountNumber: string;
  bankIban: string;
  supportEmail: string;
  supportWhatsapp: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  bookCount?: number;
}

export interface Book {
  id: number;
  title: string;
  author: string;
  publisher: string;
  publicationYear: number;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  language: string;
  pages: number;
  shortDescription: string;
  fullDescription: string;
  coverImageUrl: string | null;
  coverPalette: string;
  pdfOriginalName: string;
  pdfSizeBytes: number;
  isPublished: boolean;
  isFeatured: boolean;
  isPopular: boolean;
  isSample: boolean;
  downloadCount: number;
  createdAt: string;
}

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  mobileNumber: string | null;
  authProvider: string;
  createdAt: string;
}

export interface SubscriptionRecord {
  id: number;
  userId: number;
  paymentId: number;
  planName: string;
  amountPkr: number;
  status: 'active' | 'expired' | 'cancelled';
  startsAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  userId: number;
  paymentMethod: string;
  transactionRef: string;
  paymentDate: string;
  amountPkr: number;
  receiptMimeType: string;
  status: 'pending' | 'approved' | 'rejected';
  adminRemarks: string | null;
  reviewedByAdminEmail: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface DownloadRecord {
  id: number;
  bookId: number;
  bookTitle: string;
  bookAuthor: string;
  downloadedAt: string;
}

export interface UserDashboardData {
  user: UserProfile;
  subscription: SubscriptionRecord | null;
  latestSubscription: SubscriptionRecord | null;
  latestPayment: PaymentRecord | null;
  payments: PaymentRecord[];
  expiringSoon: boolean;
  daysRemaining: number;
  availableDownloads: number;
  downloads: DownloadRecord[];
}

export interface AdminProfile {
  id: number;
  fullName: string;
  email: string;
  role: string;
}

export interface AdminStats {
  totalUsers: number;
  totalBooks: number;
  activeSubscriptions: number;
  expiredSubscriptions: number;
  pendingPayments: number;
  approvedPayments: number;
  rejectedPayments: number;
  totalRevenuePkr: number;
  totalDownloads: number;
}

export interface AdminPaymentRecord extends PaymentRecord {
  userName: string;
  userEmail: string;
  userMobile: string | null;
}

export interface AdminUserSummary {
  id: number;
  fullName: string;
  email: string;
  mobileNumber: string | null;
  authProvider: string;
  isActive: boolean;
  createdAt: string;
  subscriptionStatus: string;
  subscriptionExpiresAt: string | null;
  downloadCount: number;
}

export interface AdminSubscriptionRecord {
  id: number;
  userId: number;
  userName: string;
  userEmail: string;
  paymentId: number;
  planName: string;
  amountPkr: number;
  status: string;
  startsAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface AdminDownloadRecord {
  id: number;
  userId: number;
  userName: string;
  userEmail: string;
  bookId: number;
  bookTitle: string;
  ipAddress: string | null;
  downloadedAt: string;
}

export interface AuditLogRecord {
  id: number;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: string | null;
  createdAt: string;
}

export interface ContactMessageRecord {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}
