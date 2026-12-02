import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import { and, count, desc, eq, gt, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  adminUsers,
  auditLogs,
  books,
  categories,
  contactMessages,
  downloads,
  payments,
  sessions,
  subscriptions,
  users,
  websiteSettings,
} from './src/db/schema.ts';
import {
  createSessionToken,
  createSignedDownloadToken,
  hashPassword,
  requireAdmin,
  requireUser,
  revokeSessionToken,
  verifyConfiguredAdminPasscode,
  verifyPassword,
  verifySignedDownloadToken,
} from './src/server/auth.ts';
import type { AuthRequest } from './src/server/auth.ts';
import { ensureSeeded } from './src/server/seed.ts';
import {
  COVER_STORAGE_DIR,
  PDF_STORAGE_DIR,
  RECEIPT_STORAGE_DIR,
  ensureSamplePdfOnDisk,
  ensureStorageDirs,
  resolveSafeStoragePath,
} from './src/server/storage.ts';
import {
  expireOverdueSubscriptions,
  getActiveSubscriptionForUser,
  getPublicWebsiteSettings,
  getUserSubscriptionSummary,
  recordAdminAuditLog,
} from './src/server/subscriptions.ts';

dotenv.config();
ensureStorageDirs();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', true);
app.use(express.json({ limit: '2mb' }));

// Reject malformed JSON payloads cleanly
app.use((err: Error, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }
  return next(err);
});

// Lazy idempotent database seeding middleware for API requests
app.use('/api', async (_req, res, next) => {
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    console.error('Database initialization error:', err);
    res.status(503).json({ error: 'Service database is temporarily unavailable.' });
  }
});

// Magic byte validators for uploaded files
function isValidPdfBuffer(buf: Buffer): boolean {
  return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

function isValidImageBuffer(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function sanitizeBookForClient(row: {
  id: number;
  title: string;
  author: string;
  publisher: string;
  publicationYear: number;
  categoryId: number;
  categoryName?: string | null;
  categorySlug?: string | null;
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
  createdAt: Date;
}) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    publisher: row.publisher,
    publicationYear: row.publicationYear,
    categoryId: row.categoryId,
    categoryName: row.categoryName ?? 'General',
    categorySlug: row.categorySlug ?? 'general',
    language: row.language,
    pages: row.pages,
    shortDescription: row.shortDescription,
    fullDescription: row.fullDescription,
    coverImageUrl: row.coverImageUrl,
    coverPalette: row.coverPalette,
    pdfOriginalName: row.pdfOriginalName,
    pdfSizeBytes: row.pdfSizeBytes,
    isPublished: row.isPublished,
    isFeatured: row.isFeatured,
    isPopular: row.isPopular,
    isSample: row.isSample,
    downloadCount: row.downloadCount,
    createdAt: row.createdAt,
  };
}

// ============================================================================
// PUBLIC ROUTES
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/settings/public', async (_req, res) => {
  try {
    const s = await getPublicWebsiteSettings();
    res.json({
      siteName: s.siteName,
      currency: s.currency,
      subscriptionFeePkr: s.subscriptionFeePkr,
      subscriptionDurationDays: s.subscriptionDurationDays,
      jazzcashTitle: s.jazzcashTitle,
      jazzcashNumber: s.jazzcashNumber,
      easypaisaTitle: s.easypaisaTitle,
      easypaisaNumber: s.easypaisaNumber,
      bankName: s.bankName,
      bankAccountTitle: s.bankAccountTitle,
      bankAccountNumber: s.bankAccountNumber,
      bankIban: s.bankIban,
      supportEmail: s.supportEmail,
      supportWhatsapp: s.supportWhatsapp,
    });
  } catch (err) {
    console.error('Failed to load settings:', err);
    res.status(500).json({ error: 'Unable to load website settings.' });
  }
});

app.get('/api/categories', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        description: categories.description,
        bookCount: sql<number>`cast(count(${books.id}) as int)`,
      })
      .from(categories)
      .leftJoin(books, and(eq(books.categoryId, categories.id), eq(books.isPublished, true)))
      .groupBy(categories.id)
      .orderBy(categories.name);

    res.json({ categories: rows });
  } catch (err) {
    console.error('Failed to fetch categories:', err);
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

app.get('/api/books', async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const featured = req.query.featured === 'true';
    const popular = req.query.popular === 'true';

    const filters = [eq(books.isPublished, true)];

    if (featured) {
      filters.push(eq(books.isFeatured, true));
    }
    if (popular) {
      filters.push(eq(books.isPopular, true));
    }
    if (categorySlug && categorySlug !== 'all') {
      filters.push(eq(categories.slug, categorySlug));
    }
    if (search) {
      const pattern = `%${search}%`;
      const searchCond = or(
        ilike(books.title, pattern),
        ilike(books.author, pattern),
        ilike(categories.name, pattern),
        ilike(books.shortDescription, pattern)
      );
      if (searchCond) filters.push(searchCond);
    }

    const rows = await db
      .select({
        id: books.id,
        title: books.title,
        author: books.author,
        publisher: books.publisher,
        publicationYear: books.publicationYear,
        categoryId: books.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        language: books.language,
        pages: books.pages,
        shortDescription: books.shortDescription,
        fullDescription: books.fullDescription,
        coverImageUrl: books.coverImageUrl,
        coverPalette: books.coverPalette,
        pdfOriginalName: books.pdfOriginalName,
        pdfSizeBytes: books.pdfSizeBytes,
        isPublished: books.isPublished,
        isFeatured: books.isFeatured,
        isPopular: books.isPopular,
        isSample: books.isSample,
        downloadCount: books.downloadCount,
        createdAt: books.createdAt,
      })
      .from(books)
      .innerJoin(categories, eq(books.categoryId, categories.id))
      .where(and(...filters))
      .orderBy(desc(books.createdAt));

    res.json({ books: rows.map(sanitizeBookForClient) });
  } catch (err) {
    console.error('Failed to fetch books:', err);
    res.status(500).json({ error: 'Failed to load books.' });
  }
});

app.get('/api/books/:id', async (req, res) => {
  const bookId = Number(req.params.id);
  if (!Number.isInteger(bookId) || bookId <= 0) {
    return res.status(400).json({ error: 'Invalid book ID.' });
  }

  try {
    const rows = await db
      .select({
        id: books.id,
        title: books.title,
        author: books.author,
        publisher: books.publisher,
        publicationYear: books.publicationYear,
        categoryId: books.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        language: books.language,
        pages: books.pages,
        shortDescription: books.shortDescription,
        fullDescription: books.fullDescription,
        coverImageUrl: books.coverImageUrl,
        coverPalette: books.coverPalette,
        pdfOriginalName: books.pdfOriginalName,
        pdfSizeBytes: books.pdfSizeBytes,
        isPublished: books.isPublished,
        isFeatured: books.isFeatured,
        isPopular: books.isPopular,
        isSample: books.isSample,
        downloadCount: books.downloadCount,
        createdAt: books.createdAt,
      })
      .from(books)
      .innerJoin(categories, eq(books.categoryId, categories.id))
      .where(and(eq(books.id, bookId), eq(books.isPublished, true)))
      .limit(1);

    if (!rows[0]) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    res.json({ book: sanitizeBookForClient(rows[0]) });
  } catch (err) {
    console.error('Failed to fetch book detail:', err);
    res.status(500).json({ error: 'Failed to load book details.' });
  }
});

app.get('/api/covers/:filename', (req, res) => {
  try {
    const filePath = resolveSafeStoragePath(COVER_STORAGE_DIR, req.params.filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Cover image not found.' });
    }
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(filePath);
  } catch {
    return res.status(400).json({ error: 'Invalid cover path.' });
  }
});

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(4000),
});

app.post('/api/contact', async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please complete all fields with valid information.' });
  }

  try {
    await db.insert(contactMessages).values(parsed.data);
    res.status(201).json({ message: 'Your inquiry has been received. Our team will respond shortly.' });
  } catch (err) {
    console.error('Contact submission failed:', err);
    res.status(500).json({ error: 'Could not submit your message. Please try again.' });
  }
});

// ============================================================================
// USER AUTHENTICATION ROUTES
// ============================================================================

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    email: z.string().trim().email('Valid email is required').max(180),
    mobileNumber: z.string().trim().min(7, 'Valid mobile number is required').max(30),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

app.post('/api/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
  }

  const emailLower = parsed.data.email.toLowerCase();

  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, emailLower))
      .limit(1);

    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const uid = `local_${crypto.randomUUID()}`;

    const inserted = await db
      .insert(users)
      .values({
        uid,
        fullName: parsed.data.fullName,
        email: emailLower,
        mobileNumber: parsed.data.mobileNumber,
        passwordHash,
        authProvider: 'email',
      })
      .returning();

    const user = inserted[0];
    const token = await createSessionToken({ userId: user.id, role: 'user', ttlDays: 7 });

    res.status(201).json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        mobileNumber: user.mobileNumber,
        authProvider: user.authProvider,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

app.post('/api/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const emailLower = parsed.data.email.toLowerCase();

  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, emailLower))
      .limit(1);

    const user = rows[0];
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'This account has been deactivated.' });
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = await createSessionToken({ userId: user.id, role: 'user', ttlDays: 7 });

    res.json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        mobileNumber: user.mobileNumber,
        authProvider: user.authProvider,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    console.error('Login failed:', err);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

app.post('/api/auth/google', requireUser, async (req: AuthRequest, res) => {
  res.json({
    user: {
      id: req.authUser!.id,
      fullName: req.authUser!.fullName,
      email: req.authUser!.email,
      mobileNumber: req.authUser!.mobileNumber,
      authProvider: req.authUser!.authProvider,
      createdAt: req.authUser!.createdAt,
    },
  });
});

app.post('/api/auth/logout', async (req, res) => {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token && !token.includes('.')) {
      try {
        await revokeSessionToken(token);
      } catch {
        // Ignore cleanup failures on logout
      }
    }
  }
  res.json({ ok: true });
});

app.get('/api/me', requireUser, async (req: AuthRequest, res) => {
  try {
    const u = req.authUser!;
    const subSummary = await getUserSubscriptionSummary(u.id);

    const downloadHistory = await db
      .select({
        id: downloads.id,
        bookId: books.id,
        bookTitle: books.title,
        bookAuthor: books.author,
        downloadedAt: downloads.downloadedAt,
      })
      .from(downloads)
      .innerJoin(books, eq(downloads.bookId, books.id))
      .where(eq(downloads.userId, u.id))
      .orderBy(desc(downloads.downloadedAt))
      .limit(50);

    const [{ value: publishedBooksCount }] = await db
      .select({ value: count() })
      .from(books)
      .where(eq(books.isPublished, true));

    res.json({
      user: {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        mobileNumber: u.mobileNumber,
        authProvider: u.authProvider,
        createdAt: u.createdAt,
      },
      subscription: subSummary.activeSubscription,
      latestSubscription: subSummary.latestSubscription,
      latestPayment: subSummary.latestPayment,
      payments: subSummary.payments,
      expiringSoon: subSummary.expiringSoon,
      daysRemaining: subSummary.daysRemaining,
      availableDownloads: subSummary.activeSubscription ? publishedBooksCount : 0,
      downloads: downloadHistory,
    });
  } catch (err) {
    console.error('Failed to load user profile:', err);
    res.status(500).json({ error: 'Unable to load your dashboard data.' });
  }
});

// ============================================================================
// SUBSCRIPTION PAYMENT SUBMISSION & RECEIPT VIEWING
// ============================================================================

const paymentBodySchema = z.object({
  paymentMethod: z.enum(['JazzCash', 'Easypaisa', 'Bank Transfer']),
  transactionRef: z.string().trim().min(4, 'Transaction ID is required').max(120),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid payment date (YYYY-MM-DD) is required'),
  amountPkr: z.coerce.number().int().min(1),
});

app.post(
  '/api/payments',
  requireUser,
  uploadMemory.single('receipt'),
  async (req: AuthRequest, res) => {
    const parsed = paymentBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid payment fields.' });
    }

    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'Payment receipt screenshot or PDF is required.' });
    }

    if (file.size > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'Receipt file must be 5MB or smaller.' });
    }

    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedMimes.includes(file.mimetype)) {
      return res.status(400).json({ error: 'Receipt must be a JPG, PNG, WEBP image or PDF.' });
    }

    const isPdf = file.mimetype === 'application/pdf';
    if (isPdf && !isValidPdfBuffer(file.buffer)) {
      return res.status(400).json({ error: 'Invalid PDF receipt file.' });
    }
    if (!isPdf && !isValidImageBuffer(file.buffer, file.mimetype)) {
      return res.status(400).json({ error: 'Invalid image receipt file.' });
    }

    try {
      const settings = await getPublicWebsiteSettings();
      if (parsed.data.amountPkr < settings.subscriptionFeePkr) {
        return res.status(400).json({
          error: `Amount paid must be at least Rs. ${settings.subscriptionFeePkr}.`,
        });
      }

      const activeSub = await getActiveSubscriptionForUser(req.authUser!.id);
      if (activeSub) {
        return res.status(400).json({
          error: 'You already have an active subscription.',
        });
      }

      const pendingExisting = await db
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.userId, req.authUser!.id), eq(payments.status, 'pending')))
        .limit(1);

      if (pendingExisting.length > 0) {
        return res.status(409).json({
          error: 'You already have a payment awaiting administrator verification.',
        });
      }

      const ext = isPdf
        ? '.pdf'
        : file.mimetype === 'image/png'
        ? '.png'
        : file.mimetype === 'image/webp'
        ? '.webp'
        : '.jpg';
      const storageKey = `receipt_${req.authUser!.id}_${crypto.randomUUID()}${ext}`;
      const fullPath = resolveSafeStoragePath(RECEIPT_STORAGE_DIR, storageKey);
      fs.writeFileSync(fullPath, file.buffer);

      const inserted = await db
        .insert(payments)
        .values({
          userId: req.authUser!.id,
          paymentMethod: parsed.data.paymentMethod,
          transactionRef: parsed.data.transactionRef,
          paymentDate: parsed.data.paymentDate,
          amountPkr: parsed.data.amountPkr,
          receiptStorageKey: storageKey,
          receiptMimeType: file.mimetype,
          status: 'pending',
        })
        .returning();

      res.status(201).json({
        message:
          'Your payment has been submitted successfully. Your subscription will be activated after administrator verification.',
        payment: inserted[0],
      });
    } catch (err) {
      console.error('Payment submission failed:', err);
      res.status(500).json({ error: 'Failed to submit payment. Please try again.' });
    }
  }
);

app.get('/api/payments/:id/receipt', async (req: AuthRequest, res, next) => {
  // Allow either authenticated admin OR the payment owner
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  // Try admin check first silently
  const token = header.slice('Bearer '.length).trim();
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  try {
    const paymentId = Number(req.params.id);
    if (!Number.isInteger(paymentId) || paymentId <= 0) {
      return res.status(400).json({ error: 'Invalid payment ID.' });
    }

    const paymentRows = await db
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);

    const payment = paymentRows[0];
    if (!payment) {
      return res.status(404).json({ error: 'Payment record not found.' });
    }

    // Check admin session
    const adminSess = await db
      .select()
      .from(adminUsers)
      .innerJoin(sessions, eq(sessions.adminId, adminUsers.id))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          eq(sessions.role, 'admin'),
          gt(sessions.expiresAt, new Date()),
          eq(adminUsers.isActive, true)
        )
      )
      .limit(1);

    if (adminSess.length > 0) {
      const filePath = resolveSafeStoragePath(RECEIPT_STORAGE_DIR, payment.receiptStorageKey);
      if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Receipt file missing.' });
      res.setHeader('Content-Type', payment.receiptMimeType);
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(filePath);
    }

    // Otherwise run requireUser and check ownership or Google Admin
    return requireUser(req, res, async () => {
      const user = req.authUser!;
      const adminByEmail = await db
        .select()
        .from(adminUsers)
        .where(and(eq(adminUsers.email, user.email), eq(adminUsers.isActive, true)))
        .limit(1);

      const envAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      const isAuthorized =
        payment.userId === user.id ||
        adminByEmail.length > 0 ||
        (envAdminEmail && envAdminEmail === user.email);

      if (!isAuthorized) {
        return res.status(403).json({ error: 'Not authorized to view this receipt.' });
      }

      const filePath = resolveSafeStoragePath(RECEIPT_STORAGE_DIR, payment.receiptStorageKey);
      if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'Receipt file not found.' });
      }
      res.setHeader('Content-Type', payment.receiptMimeType);
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(filePath);
    });
  } catch (err) {
    return next(err);
  }
});

// ============================================================================
// PROTECTED PDF DOWNLOAD ROUTES (STRICT SERVER-SIDE VERIFICATION)
// ============================================================================

app.post('/api/books/:id/download-link', requireUser, async (req: AuthRequest, res) => {
  const bookId = Number(req.params.id);
  if (!Number.isInteger(bookId) || bookId <= 0) {
    return res.status(400).json({ error: 'Invalid book ID.' });
  }

  try {
    const bookRows = await db
      .select({ id: books.id, title: books.title, isPublished: books.isPublished })
      .from(books)
      .where(and(eq(books.id, bookId), eq(books.isPublished, true)))
      .limit(1);

    if (!bookRows[0]) {
      return res.status(404).json({ error: 'Book not found or currently unpublished.' });
    }

    const activeSub = await getActiveSubscriptionForUser(req.authUser!.id);
    if (!activeSub) {
      const summary = await getUserSubscriptionSummary(req.authUser!.id);
      if (summary.latestPayment?.status === 'pending') {
        return res.status(403).json({
          code: 'PAYMENT_PENDING',
          error:
            'Your payment is awaiting administrator verification. Downloads unlock as soon as it is approved.',
        });
      }
      if (summary.latestSubscription?.status === 'expired') {
        return res.status(403).json({
          code: 'SUBSCRIPTION_EXPIRED',
          error: 'Your monthly subscription has expired. Please renew for Rs. 500 to continue downloading.',
        });
      }
      return res.status(403).json({
        code: 'SUBSCRIPTION_REQUIRED',
        error: 'An active Monthly Membership (Rs. 500 / 30 days) is required to download PDF books.',
      });
    }

    const downloadToken = createSignedDownloadToken({
      userId: req.authUser!.id,
      bookId,
      subscriptionId: activeSub.id,
    });

    res.json({
      downloadUrl: `/api/books/download-file/${encodeURIComponent(downloadToken)}`,
      expiresInSeconds: 120,
    });
  } catch (err) {
    console.error('Failed to issue download link:', err);
    res.status(500).json({ error: 'Unable to authorize PDF download.' });
  }
});

app.get('/api/books/download-file/:token', async (req, res) => {
  const payload = verifySignedDownloadToken(req.params.token);
  if (!payload) {
    return res.status(403).json({ error: 'Download link is invalid or has expired. Please try again.' });
  }

  try {
    // Re-verify user and active subscription in PostgreSQL on every file download
    const userRows = await db
      .select()
      .from(users)
      .where(and(eq(users.id, payload.userId), eq(users.isActive, true)))
      .limit(1);

    if (!userRows[0]) {
      return res.status(403).json({ error: 'User account is not active.' });
    }

    const activeSub = await getActiveSubscriptionForUser(payload.userId);
    if (!activeSub || activeSub.id !== payload.subscriptionId) {
      return res.status(403).json({ error: 'Active subscription required to download this PDF.' });
    }

    const bookRows = await db
      .select({
        book: books,
        categoryName: categories.name,
      })
      .from(books)
      .innerJoin(categories, eq(books.categoryId, categories.id))
      .where(and(eq(books.id, payload.bookId), eq(books.isPublished, true)))
      .limit(1);

    if (!bookRows[0]) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    const { book, categoryName } = bookRows[0];
    let filePath = resolveSafeStoragePath(PDF_STORAGE_DIR, book.pdfStorageKey);

    if (!fs.existsSync(filePath) && book.isSample) {
      filePath = await ensureSamplePdfOnDisk(book.pdfStorageKey, {
        title: book.title,
        author: book.author,
        publisher: book.publisher,
        publicationYear: book.publicationYear,
        category: categoryName,
        language: book.language,
        pages: book.pages,
        description: book.fullDescription,
      });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Protected PDF file is not available on storage.' });
    }

    // Record download log and increment counter
    await db.insert(downloads).values({
      userId: payload.userId,
      bookId: book.id,
      subscriptionId: activeSub.id,
      ipAddress: req.ip || null,
      userAgent: req.headers['user-agent']?.slice(0, 240) || null,
    });

    await db
      .update(books)
      .set({ downloadCount: sql`${books.downloadCount} + 1` })
      .where(eq(books.id, book.id));

    const safeDownloadName =
      book.pdfOriginalName.replace(/[^a-zA-Z0-9._-]/g, '_') || `book_${book.id}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(filePath);
  } catch (err) {
    console.error('Protected PDF stream error:', err);
    return res.status(500).json({ error: 'Failed to deliver protected PDF.' });
  }
});

// ============================================================================
// ADMIN AUTHENTICATION & BOOTSTRAP ROUTES
// ============================================================================

app.get('/api/admin/auth/status', async (_req, res) => {
  try {
    const admins = await db
      .select({ id: adminUsers.id, passwordHash: adminUsers.passwordHash })
      .from(adminUsers);

    const hasPasswordAdmin = admins.some((a) => Boolean(a.passwordHash));
    const passcodeConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());

    res.json({
      hasAdminAccount: admins.length > 0,
      hasPasswordAdmin,
      passcodeConfigured,
      canClaimFirstAdmin: !hasPasswordAdmin && !passcodeConfigured,
    });
  } catch (err) {
    console.error('Failed to check admin auth status:', err);
    res.status(500).json({ error: 'Unable to check administrator setup status.' });
  }
});

const adminClaimSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(180),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

app.post('/api/admin/auth/claim', async (req, res) => {
  if (process.env.ADMIN_PASSCODE?.trim()) {
    return res.status(403).json({
      error: 'Administrator passcode is configured via environment variables. Claiming is disabled.',
    });
  }

  const parsed = adminClaimSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup fields.' });
  }

  try {
    const existing = await db.select().from(adminUsers);
    if (existing.some((a) => Boolean(a.passwordHash))) {
      return res.status(409).json({
        error: 'An administrator account has already been claimed. Please sign in.',
      });
    }

    const emailLower = parsed.data.email.toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);

    const inserted = await db
      .insert(adminUsers)
      .values({
        fullName: parsed.data.fullName,
        email: emailLower,
        passwordHash,
        role: 'super_admin',
        isActive: true,
      })
      .onConflictDoUpdate({
        target: adminUsers.email,
        set: {
          fullName: parsed.data.fullName,
          passwordHash,
          isActive: true,
        },
      })
      .returning();

    const admin = inserted[0];
    const token = await createSessionToken({ adminId: admin.id, role: 'admin', ttlDays: 3 });

    await recordAdminAuditLog({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'ADMIN_ACCOUNT_CLAIMED',
      targetType: 'admin_user',
      targetId: admin.id,
      details: 'Initial super administrator account claimed',
    });

    res.status(201).json({
      token,
      admin: {
        id: admin.id,
        fullName: admin.fullName,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (err) {
    console.error('Admin claim failed:', err);
    res.status(500).json({ error: 'Unable to claim administrator account.' });
  }
});

const adminLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

app.post('/api/admin/auth/login', async (req, res) => {
  const parsed = adminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Administrator email and password are required.' });
  }

  const emailLower = parsed.data.email.toLowerCase();

  try {
    // 1. Check configured environment passcode first (always overrides fallback if configured)
    if (process.env.ADMIN_PASSCODE?.trim() && verifyConfiguredAdminPasscode(parsed.data.password)) {
      const envAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      if (envAdminEmail && envAdminEmail !== emailLower) {
        return res.status(401).json({ error: 'Invalid administrator credentials.' });
      }

      const upserted = await db
        .insert(adminUsers)
        .values({
          fullName: 'Library Administrator',
          email: emailLower,
          role: 'super_admin',
          isActive: true,
        })
        .onConflictDoUpdate({
          target: adminUsers.email,
          set: { isActive: true },
        })
        .returning();

      const admin = upserted[0];
      const token = await createSessionToken({ adminId: admin.id, role: 'admin', ttlDays: 3 });

      await recordAdminAuditLog({
        adminId: admin.id,
        adminEmail: admin.email,
        action: 'ADMIN_LOGIN',
        targetType: 'session',
        details: 'Signed in via configured admin passcode',
      });

      return res.json({
        token,
        admin: {
          id: admin.id,
          fullName: admin.fullName,
          email: admin.email,
          role: admin.role,
        },
      });
    }

    // 2. Verify claimed/stored admin_users passwordHash
    const rows = await db
      .select()
      .from(adminUsers)
      .where(and(eq(adminUsers.email, emailLower), eq(adminUsers.isActive, true)))
      .limit(1);

    const admin = rows[0];
    if (!admin || !admin.passwordHash) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const valid = await verifyPassword(parsed.data.password, admin.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const token = await createSessionToken({ adminId: admin.id, role: 'admin', ttlDays: 3 });

    await recordAdminAuditLog({
      adminId: admin.id,
      adminEmail: admin.email,
      action: 'ADMIN_LOGIN',
      targetType: 'session',
      details: 'Signed in via password',
    });

    return res.json({
      token,
      admin: {
        id: admin.id,
        fullName: admin.fullName,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (err) {
    console.error('Admin login error:', err);
    return res.status(500).json({ error: 'Administrator sign-in failed.' });
  }
});

app.get('/api/admin/me', requireAdmin, (req: AuthRequest, res) => {
  res.json({ admin: req.authAdmin });
});

// ============================================================================
// ADMIN DASHBOARD MANAGEMENT ROUTES
// ============================================================================

app.get('/api/admin/stats', requireAdmin, async (_req, res) => {
  try {
    await expireOverdueSubscriptions();

    const [
      [{ value: totalUsers }],
      [{ value: totalBooks }],
      [{ value: activeSubscriptions }],
      [{ value: expiredSubscriptions }],
      [{ value: pendingPayments }],
      [{ value: approvedPayments }],
      [{ value: rejectedPayments }],
      [{ totalRevenue }],
      [{ value: totalDownloads }],
    ] = await Promise.all([
      db.select({ value: count() }).from(users),
      db.select({ value: count() }).from(books),
      db.select({ value: count() }).from(subscriptions).where(eq(subscriptions.status, 'active')),
      db.select({ value: count() }).from(subscriptions).where(eq(subscriptions.status, 'expired')),
      db.select({ value: count() }).from(payments).where(eq(payments.status, 'pending')),
      db.select({ value: count() }).from(payments).where(eq(payments.status, 'approved')),
      db.select({ value: count() }).from(payments).where(eq(payments.status, 'rejected')),
      db
        .select({
          totalRevenue: sql<number>`coalesce(sum(${payments.amountPkr}), 0)::int`,
        })
        .from(payments)
        .where(eq(payments.status, 'approved')),
      db.select({ value: count() }).from(downloads),
    ]);

    res.json({
      stats: {
        totalUsers,
        totalBooks,
        activeSubscriptions,
        expiredSubscriptions,
        pendingPayments,
        approvedPayments,
        rejectedPayments,
        totalRevenuePkr: totalRevenue,
        totalDownloads,
      },
    });
  } catch (err) {
    console.error('Failed to fetch admin stats:', err);
    res.status(500).json({ error: 'Unable to fetch dashboard statistics.' });
  }
});

app.get('/api/admin/payments', requireAdmin, async (req, res) => {
  try {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';

    const baseQuery = db
      .select({
        id: payments.id,
        userId: payments.userId,
        userName: users.fullName,
        userEmail: users.email,
        userMobile: users.mobileNumber,
        paymentMethod: payments.paymentMethod,
        transactionRef: payments.transactionRef,
        paymentDate: payments.paymentDate,
        amountPkr: payments.amountPkr,
        receiptMimeType: payments.receiptMimeType,
        status: payments.status,
        adminRemarks: payments.adminRemarks,
        reviewedByAdminEmail: payments.reviewedByAdminEmail,
        reviewedAt: payments.reviewedAt,
        createdAt: payments.createdAt,
      })
      .from(payments)
      .innerJoin(users, eq(payments.userId, users.id));

    const rows =
      statusFilter !== 'all'
        ? await baseQuery.where(eq(payments.status, statusFilter)).orderBy(desc(payments.createdAt))
        : await baseQuery.orderBy(desc(payments.createdAt));

    res.json({ payments: rows });
  } catch (err) {
    console.error('Failed to list payments:', err);
    res.status(500).json({ error: 'Unable to load payments.' });
  }
});

app.post('/api/admin/payments/:id/approve', requireAdmin, async (req: AuthRequest, res) => {
  const paymentId = Number(req.params.id);
  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    return res.status(400).json({ error: 'Invalid payment ID.' });
  }

  try {
    const settings = await getPublicWebsiteSettings();
    const durationDays = settings.subscriptionDurationDays || 30;

    const result = await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(payments)
        .where(eq(payments.id, paymentId))
        .limit(1);

      const payment = existing[0];
      if (!payment) {
        return { error: 'Payment not found.', status: 404 as const };
      }
      if (payment.status !== 'pending') {
        return { error: `Payment has already been ${payment.status}.`, status: 409 as const };
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

      await tx
        .update(payments)
        .set({
          status: 'approved',
          adminRemarks: typeof req.body?.remarks === 'string' ? req.body.remarks.trim() || null : null,
          reviewedByAdminId: req.authAdmin!.id,
          reviewedByAdminEmail: req.authAdmin!.email,
          reviewedAt: now,
        })
        .where(eq(payments.id, paymentId));

      // Mark any older active subscriptions for this user as expired/superseded cleanly
      await tx
        .update(subscriptions)
        .set({ status: 'expired' })
        .where(and(eq(subscriptions.userId, payment.userId), eq(subscriptions.status, 'active')));

      const [sub] = await tx
        .insert(subscriptions)
        .values({
          userId: payment.userId,
          paymentId: payment.id,
          planName: 'Monthly Membership',
          amountPkr: payment.amountPkr,
          status: 'active',
          startsAt: now,
          expiresAt,
          approvedByAdminId: req.authAdmin!.id,
        })
        .returning();

      return { subscription: sub, payment };
    });

    if ('error' in result) {
      return res.status(result.status!).json({ error: result.error });
    }

    await recordAdminAuditLog({
      adminId: req.authAdmin!.id,
      adminEmail: req.authAdmin!.email,
      action: 'APPROVE_PAYMENT',
      targetType: 'payment',
      targetId: paymentId,
      details: `Approved Rs. ${result.payment.amountPkr} (${result.payment.transactionRef}) and activated ${durationDays}-day subscription`,
    });

    res.json({
      message: 'Payment approved and 30-day subscription activated.',
      subscription: result.subscription,
    });
  } catch (err) {
    console.error('Payment approval failed:', err);
    res.status(500).json({ error: 'Unable to approve payment.' });
  }
});

const rejectSchema = z.object({
  remarks: z.string().trim().min(3, 'Please provide rejection remarks for the user').max(500),
});

app.post('/api/admin/payments/:id/reject', requireAdmin, async (req: AuthRequest, res) => {
  const paymentId = Number(req.params.id);
  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    return res.status(400).json({ error: 'Invalid payment ID.' });
  }

  const parsed = rejectSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Rejection remarks are required.' });
  }

  try {
    const existing = await db
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);

    const payment = existing[0];
    if (!payment) {
      return res.status(404).json({ error: 'Payment not found.' });
    }
    if (payment.status !== 'pending') {
      return res.status(409).json({ error: `Payment has already been ${payment.status}.` });
    }

    await db
      .update(payments)
      .set({
        status: 'rejected',
        adminRemarks: parsed.data.remarks,
        reviewedByAdminId: req.authAdmin!.id,
        reviewedByAdminEmail: req.authAdmin!.email,
        reviewedAt: new Date(),
      })
      .where(eq(payments.id, paymentId));

    await recordAdminAuditLog({
      adminId: req.authAdmin!.id,
      adminEmail: req.authAdmin!.email,
      action: 'REJECT_PAYMENT',
      targetType: 'payment',
      targetId: paymentId,
      details: `Rejected (${payment.transactionRef}): ${parsed.data.remarks}`,
    });

    res.json({ message: 'Payment rejected with remarks.' });
  } catch (err) {
    console.error('Payment rejection failed:', err);
    res.status(500).json({ error: 'Unable to reject payment.' });
  }
});

app.get('/api/admin/books', requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: books.id,
        title: books.title,
        author: books.author,
        publisher: books.publisher,
        publicationYear: books.publicationYear,
        categoryId: books.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        language: books.language,
        pages: books.pages,
        shortDescription: books.shortDescription,
        fullDescription: books.fullDescription,
        coverImageUrl: books.coverImageUrl,
        coverPalette: books.coverPalette,
        pdfOriginalName: books.pdfOriginalName,
        pdfSizeBytes: books.pdfSizeBytes,
        isPublished: books.isPublished,
        isFeatured: books.isFeatured,
        isPopular: books.isPopular,
        isSample: books.isSample,
        downloadCount: books.downloadCount,
        createdAt: books.createdAt,
      })
      .from(books)
      .innerJoin(categories, eq(books.categoryId, categories.id))
      .orderBy(desc(books.createdAt));

    res.json({ books: rows.map(sanitizeBookForClient) });
  } catch (err) {
    console.error('Admin books list error:', err);
    res.status(500).json({ error: 'Unable to load books.' });
  }
});

const bookMetaSchema = z.object({
  title: z.string().trim().min(2).max(200),
  author: z.string().trim().min(2).max(160),
  publisher: z.string().trim().min(2).max(160),
  publicationYear: z.coerce.number().int().min(1000).max(2100),
  categoryId: z.coerce.number().int().positive(),
  language: z.string().trim().min(2).max(60),
  pages: z.coerce.number().int().min(1).max(20000),
  shortDescription: z.string().trim().min(10).max(600),
  fullDescription: z.string().trim().min(10).max(8000).optional(),
  coverPalette: z.string().trim().max(30).optional(),
  isPublished: z.union([z.boolean(), z.string()]).optional(),
  isFeatured: z.union([z.boolean(), z.string()]).optional(),
  isPopular: z.union([z.boolean(), z.string()]).optional(),
});

function toBool(val: boolean | string | undefined, fallback: boolean): boolean {
  if (typeof val === 'boolean') return val;
  if (val === 'true') return true;
  if (val === 'false') return false;
  return fallback;
}

app.post(
  '/api/admin/books',
  requireAdmin,
  uploadMemory.fields([
    { name: 'pdf', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  async (req: AuthRequest, res) => {
    const parsed = bookMetaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid book fields.' });
    }

    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const pdfFile = files?.pdf?.[0];
    const coverFile = files?.cover?.[0];

    if (!pdfFile) {
      return res.status(400).json({ error: 'A PDF book file is required.' });
    }
    if (pdfFile.mimetype !== 'application/pdf' || !isValidPdfBuffer(pdfFile.buffer)) {
      return res.status(400).json({ error: 'Uploaded book file must be a valid PDF.' });
    }

    let coverUrl: string | null = null;
    if (coverFile) {
      const allowedCover = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
      if (!allowedCover.includes(coverFile.mimetype) || !isValidImageBuffer(coverFile.buffer, coverFile.mimetype)) {
        return res.status(400).json({ error: 'Cover image must be a valid JPG, PNG, or WEBP.' });
      }
      if (coverFile.size > 5 * 1024 * 1024) {
        return res.status(400).json({ error: 'Cover image must be 5MB or smaller.' });
      }
      const coverExt =
        coverFile.mimetype === 'image/png' ? '.png' : coverFile.mimetype === 'image/webp' ? '.webp' : '.jpg';
      const coverFilename = `cover_${crypto.randomUUID()}${coverExt}`;
      const coverPath = resolveSafeStoragePath(COVER_STORAGE_DIR, coverFilename);
      fs.writeFileSync(coverPath, coverFile.buffer);
      coverUrl = `/api/covers/${coverFilename}`;
    }

    try {
      const pdfStorageKey = `book_${crypto.randomUUID()}.pdf`;
      const pdfPath = resolveSafeStoragePath(PDF_STORAGE_DIR, pdfStorageKey);
      fs.writeFileSync(pdfPath, pdfFile.buffer);

      const [inserted] = await db
        .insert(books)
        .values({
          title: parsed.data.title,
          author: parsed.data.author,
          publisher: parsed.data.publisher,
          publicationYear: parsed.data.publicationYear,
          categoryId: parsed.data.categoryId,
          language: parsed.data.language,
          pages: parsed.data.pages,
          shortDescription: parsed.data.shortDescription,
          fullDescription: parsed.data.fullDescription?.trim() || parsed.data.shortDescription,
          coverImageUrl: coverUrl,
          coverPalette: parsed.data.coverPalette || 'emerald',
          pdfStorageKey,
          pdfOriginalName: pdfFile.originalname.slice(0, 180) || `${parsed.data.title}.pdf`,
          pdfSizeBytes: pdfFile.size,
          isPublished: toBool(parsed.data.isPublished, true),
          isFeatured: toBool(parsed.data.isFeatured, false),
          isPopular: toBool(parsed.data.isPopular, false),
          isSample: false,
        })
        .returning();

      await recordAdminAuditLog({
        adminId: req.authAdmin!.id,
        adminEmail: req.authAdmin!.email,
        action: 'CREATE_BOOK',
        targetType: 'book',
        targetId: inserted.id,
        details: `Added "${inserted.title}" by ${inserted.author}`,
      });

      res.status(201).json({ book: sanitizeBookForClient(inserted) });
    } catch (err) {
      console.error('Book creation failed:', err);
      res.status(500).json({ error: 'Unable to save book.' });
    }
  }
);

app.put(
  '/api/admin/books/:id',
  requireAdmin,
  uploadMemory.fields([
    { name: 'pdf', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  async (req: AuthRequest, res) => {
    const bookId = Number(req.params.id);
    if (!Number.isInteger(bookId) || bookId <= 0) {
      return res.status(400).json({ error: 'Invalid book ID.' });
    }

    const parsed = bookMetaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid book fields.' });
    }

    try {
      const existingRows = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
      const existing = existingRows[0];
      if (!existing) {
        return res.status(404).json({ error: 'Book not found.' });
      }

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const pdfFile = files?.pdf?.[0];
      const coverFile = files?.cover?.[0];

      let nextPdfKey = existing.pdfStorageKey;
      let nextPdfName = existing.pdfOriginalName;
      let nextPdfSize = existing.pdfSizeBytes;
      let nextIsSample = existing.isSample;

      if (pdfFile) {
        if (pdfFile.mimetype !== 'application/pdf' || !isValidPdfBuffer(pdfFile.buffer)) {
          return res.status(400).json({ error: 'Uploaded book file must be a valid PDF.' });
        }
        nextPdfKey = `book_${crypto.randomUUID()}.pdf`;
        const pdfPath = resolveSafeStoragePath(PDF_STORAGE_DIR, nextPdfKey);
        fs.writeFileSync(pdfPath, pdfFile.buffer);
        nextPdfName = pdfFile.originalname.slice(0, 180) || `${parsed.data.title}.pdf`;
        nextPdfSize = pdfFile.size;
        nextIsSample = false;
      }

      let nextCoverUrl = existing.coverImageUrl;
      if (coverFile) {
        const allowedCover = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
        if (!allowedCover.includes(coverFile.mimetype) || !isValidImageBuffer(coverFile.buffer, coverFile.mimetype)) {
          return res.status(400).json({ error: 'Cover image must be a valid JPG, PNG, or WEBP.' });
        }
        const coverExt =
          coverFile.mimetype === 'image/png' ? '.png' : coverFile.mimetype === 'image/webp' ? '.webp' : '.jpg';
        const coverFilename = `cover_${crypto.randomUUID()}${coverExt}`;
        const coverPath = resolveSafeStoragePath(COVER_STORAGE_DIR, coverFilename);
        fs.writeFileSync(coverPath, coverFile.buffer);
        nextCoverUrl = `/api/covers/${coverFilename}`;
      }

      const [updated] = await db
        .update(books)
        .set({
          title: parsed.data.title,
          author: parsed.data.author,
          publisher: parsed.data.publisher,
          publicationYear: parsed.data.publicationYear,
          categoryId: parsed.data.categoryId,
          language: parsed.data.language,
          pages: parsed.data.pages,
          shortDescription: parsed.data.shortDescription,
          fullDescription: parsed.data.fullDescription?.trim() || parsed.data.shortDescription,
          coverImageUrl: nextCoverUrl,
          coverPalette: parsed.data.coverPalette || existing.coverPalette,
          pdfStorageKey: nextPdfKey,
          pdfOriginalName: nextPdfName,
          pdfSizeBytes: nextPdfSize,
          isSample: nextIsSample,
          isPublished: toBool(parsed.data.isPublished, existing.isPublished),
          isFeatured: toBool(parsed.data.isFeatured, existing.isFeatured),
          isPopular: toBool(parsed.data.isPopular, existing.isPopular),
          updatedAt: new Date(),
        })
        .where(eq(books.id, bookId))
        .returning();

      await recordAdminAuditLog({
        adminId: req.authAdmin!.id,
        adminEmail: req.authAdmin!.email,
        action: 'UPDATE_BOOK',
        targetType: 'book',
        targetId: bookId,
        details: `Updated "${updated.title}"`,
      });

      res.json({ book: sanitizeBookForClient(updated) });
    } catch (err) {
      console.error('Book update failed:', err);
      res.status(500).json({ error: 'Unable to update book.' });
    }
  }
);

app.patch('/api/admin/books/:id/flags', requireAdmin, async (req: AuthRequest, res) => {
  const bookId = Number(req.params.id);
  if (!Number.isInteger(bookId) || bookId <= 0) {
    return res.status(400).json({ error: 'Invalid book ID.' });
  }

  try {
    const existingRows = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    const [updated] = await db
      .update(books)
      .set({
        isPublished:
          typeof req.body.isPublished === 'boolean' ? req.body.isPublished : existing.isPublished,
        isFeatured:
          typeof req.body.isFeatured === 'boolean' ? req.body.isFeatured : existing.isFeatured,
        isPopular:
          typeof req.body.isPopular === 'boolean' ? req.body.isPopular : existing.isPopular,
        updatedAt: new Date(),
      })
      .where(eq(books.id, bookId))
      .returning();

    await recordAdminAuditLog({
      adminId: req.authAdmin!.id,
      adminEmail: req.authAdmin!.email,
      action: 'TOGGLE_BOOK_FLAGS',
      targetType: 'book',
      targetId: bookId,
      details: `Updated visibility/feature flags for "${updated.title}"`,
    });

    res.json({ book: sanitizeBookForClient(updated) });
  } catch (err) {
    console.error('Book flags update failed:', err);
    res.status(500).json({ error: 'Unable to update book status.' });
  }
});

app.delete('/api/admin/books/:id', requireAdmin, async (req: AuthRequest, res) => {
  const bookId = Number(req.params.id);
  if (!Number.isInteger(bookId) || bookId <= 0) {
    return res.status(400).json({ error: 'Invalid book ID.' });
  }

  try {
    const existingRows = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return res.status(404).json({ error: 'Book not found.' });
    }

    await db.delete(books).where(eq(books.id, bookId));

    try {
      const pdfPath = resolveSafeStoragePath(PDF_STORAGE_DIR, existing.pdfStorageKey);
      if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
    } catch {
      // Ignore cleanup errors
    }

    await recordAdminAuditLog({
      adminId: req.authAdmin!.id,
      adminEmail: req.authAdmin!.email,
      action: 'DELETE_BOOK',
      targetType: 'book',
      targetId: bookId,
      details: `Deleted "${existing.title}"`,
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('Book deletion failed:', err);
    res.status(500).json({ error: 'Unable to delete book.' });
  }
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
});

app.post('/api/admin/categories', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid category name is required.' });
  }

  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  if (!slug) {
    return res.status(400).json({ error: 'Invalid category name.' });
  }

  try {
    const [created] = await db
      .insert(categories)
      .values({
        name: parsed.data.name,
        slug,
        description: parsed.data.description || null,
      })
      .returning();

    await recordAdminAuditLog({
      adminId: req.authAdmin!.id,
      adminEmail: req.authAdmin!.email,
      action: 'CREATE_CATEGORY',
      targetType: 'category',
      targetId: created.id,
      details: `Created category "${created.name}"`,
    });

    res.status(201).json({ category: created });
  } catch (err) {
    console.error('Category creation error:', err);
    res.status(409).json({ error: 'Category already exists or could not be created.' });
  }
});

app.get('/api/admin/users', requireAdmin, async (_req, res) => {
  try {
    await expireOverdueSubscriptions();
    const allUsers = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        mobileNumber: users.mobileNumber,
        authProvider: users.authProvider,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    const allSubs = await db
      .select()
      .from(subscriptions)
      .orderBy(desc(subscriptions.expiresAt));

    const downloadCounts = await db
      .select({
        userId: downloads.userId,
        total: sql<number>`cast(count(*) as int)`,
      })
      .from(downloads)
      .groupBy(downloads.userId);

    const dlMap = new Map(downloadCounts.map((d) => [d.userId, d.total]));
    const subMap = new Map<number, (typeof allSubs)[number]>();
    for (const s of allSubs) {
      if (!subMap.has(s.userId)) subMap.set(s.userId, s);
    }

    const enriched = allUsers.map((u) => {
      const latestSub = subMap.get(u.id);
      return {
        ...u,
        subscriptionStatus: latestSub ? latestSub.status : 'none',
        subscriptionExpiresAt: latestSub ? latestSub.expiresAt : null,
        downloadCount: dlMap.get(u.id) ?? 0,
      };
    });

    res.json({ users: enriched });
  } catch (err) {
    console.error('Failed to load users:', err);
    res.status(500).json({ error: 'Unable to load registered users.' });
  }
});

app.get('/api/admin/subscriptions', requireAdmin, async (_req, res) => {
  try {
    await expireOverdueSubscriptions();
    const rows = await db
      .select({
        id: subscriptions.id,
        userId: subscriptions.userId,
        userName: users.fullName,
        userEmail: users.email,
        paymentId: subscriptions.paymentId,
        planName: subscriptions.planName,
        amountPkr: subscriptions.amountPkr,
        status: subscriptions.status,
        startsAt: subscriptions.startsAt,
        expiresAt: subscriptions.expiresAt,
        createdAt: subscriptions.createdAt,
      })
      .from(subscriptions)
      .innerJoin(users, eq(subscriptions.userId, users.id))
      .orderBy(desc(subscriptions.createdAt));

    res.json({ subscriptions: rows });
  } catch (err) {
    console.error('Failed to load subscriptions:', err);
    res.status(500).json({ error: 'Unable to load subscriptions.' });
  }
});

app.get('/api/admin/downloads', requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: downloads.id,
        userId: downloads.userId,
        userName: users.fullName,
        userEmail: users.email,
        bookId: downloads.bookId,
        bookTitle: books.title,
        ipAddress: downloads.ipAddress,
        downloadedAt: downloads.downloadedAt,
      })
      .from(downloads)
      .innerJoin(users, eq(downloads.userId, users.id))
      .innerJoin(books, eq(downloads.bookId, books.id))
      .orderBy(desc(downloads.downloadedAt))
      .limit(200);

    res.json({ downloads: rows });
  } catch (err) {
    console.error('Failed to load download history:', err);
    res.status(500).json({ error: 'Unable to load download history.' });
  }
});

app.get('/api/admin/audit-logs', requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(150);

    const messages = await db
      .select()
      .from(contactMessages)
      .orderBy(desc(contactMessages.createdAt))
      .limit(50);

    res.json({ auditLogs: rows, contactMessages: messages });
  } catch (err) {
    console.error('Failed to load audit logs:', err);
    res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});

const updateSettingsSchema = z.object({
  siteName: z.string().trim().min(2).max(120),
  subscriptionFeePkr: z.coerce.number().int().min(50).max(100000),
  subscriptionDurationDays: z.coerce.number().int().min(1).max(365),
  jazzcashTitle: z.string().trim().max(120),
  jazzcashNumber: z.string().trim().max(60),
  easypaisaTitle: z.string().trim().max(120),
  easypaisaNumber: z.string().trim().max(60),
  bankName: z.string().trim().max(120),
  bankAccountTitle: z.string().trim().max(120),
  bankAccountNumber: z.string().trim().max(80),
  bankIban: z.string().trim().max(80),
  supportEmail: z.string().trim().max(160),
  supportWhatsapp: z.string().trim().max(60),
});

app.put('/api/admin/settings', requireAdmin, async (req: AuthRequest, res) => {
  const parsed = updateSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid settings input.' });
  }

  try {
    const current = await getPublicWebsiteSettings();
    const [updated] = await db
      .update(websiteSettings)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(websiteSettings.id, current.id))
      .returning();

    await recordAdminAuditLog({
      adminId: req.authAdmin!.id,
      adminEmail: req.authAdmin!.email,
      action: 'UPDATE_SETTINGS',
      targetType: 'website_settings',
      targetId: updated.id,
      details: `Updated website settings (Fee: Rs. ${updated.subscriptionFeePkr}, Duration: ${updated.subscriptionDurationDays} days)`,
    });

    res.json({ settings: updated });
  } catch (err) {
    console.error('Failed to update settings:', err);
    res.status(500).json({ error: 'Unable to update website settings.' });
  }
});

// ============================================================================
// VITE / STATIC SERVING
// ============================================================================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Digital Books Library server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
