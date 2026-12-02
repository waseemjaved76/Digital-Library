import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  mobileNumber: text('mobile_number'),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('email'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminUsers = pgTable('admin_users', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('admin'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  adminId: integer('admin_id').references(() => adminUsers.id, { onDelete: 'cascade' }),
  role: text('role').notNull().default('user'),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const books = pgTable('books', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  author: text('author').notNull(),
  publisher: text('publisher').notNull(),
  publicationYear: integer('publication_year').notNull(),
  categoryId: integer('category_id')
    .references(() => categories.id, { onDelete: 'restrict' })
    .notNull(),
  language: text('language').notNull().default('English'),
  pages: integer('pages').notNull(),
  shortDescription: text('short_description').notNull(),
  fullDescription: text('full_description').notNull(),
  coverImageUrl: text('cover_image_url'),
  coverPalette: text('cover_palette').notNull().default('slate'),
  pdfStorageKey: text('pdf_storage_key').notNull(),
  pdfOriginalName: text('pdf_original_name').notNull(),
  pdfSizeBytes: integer('pdf_size_bytes').notNull().default(0),
  isPublished: boolean('is_published').notNull().default(true),
  isFeatured: boolean('is_featured').notNull().default(false),
  isPopular: boolean('is_popular').notNull().default(false),
  isSample: boolean('is_sample').notNull().default(false),
  downloadCount: integer('download_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  paymentMethod: text('payment_method').notNull(),
  transactionRef: text('transaction_ref').notNull(),
  paymentDate: text('payment_date').notNull(),
  amountPkr: integer('amount_pkr').notNull(),
  receiptStorageKey: text('receipt_storage_key').notNull(),
  receiptMimeType: text('receipt_mime_type').notNull(),
  status: text('status').notNull().default('pending'),
  adminRemarks: text('admin_remarks'),
  reviewedByAdminId: integer('reviewed_by_admin_id').references(() => adminUsers.id, {
    onDelete: 'set null',
  }),
  reviewedByAdminEmail: text('reviewed_by_admin_email'),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  paymentId: integer('payment_id')
    .references(() => payments.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  planName: text('plan_name').notNull().default('Monthly Membership'),
  amountPkr: integer('amount_pkr').notNull().default(500),
  status: text('status').notNull().default('active'),
  startsAt: timestamp('starts_at').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  approvedByAdminId: integer('approved_by_admin_id').references(() => adminUsers.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const downloads = pgTable('downloads', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  bookId: integer('book_id')
    .references(() => books.id, { onDelete: 'cascade' })
    .notNull(),
  subscriptionId: integer('subscription_id').references(() => subscriptions.id, {
    onDelete: 'set null',
  }),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  downloadedAt: timestamp('downloaded_at').defaultNow().notNull(),
});

export const websiteSettings = pgTable('website_settings', {
  id: serial('id').primaryKey(),
  siteName: text('site_name').notNull().default('Digital Books Library'),
  currency: text('currency').notNull().default('PKR'),
  subscriptionFeePkr: integer('subscription_fee_pkr').notNull().default(500),
  subscriptionDurationDays: integer('subscription_duration_days').notNull().default(30),
  jazzcashTitle: text('jazzcash_title').notNull().default(''),
  jazzcashNumber: text('jazzcash_number').notNull().default(''),
  easypaisaTitle: text('easypaisa_title').notNull().default(''),
  easypaisaNumber: text('easypaisa_number').notNull().default(''),
  bankName: text('bank_name').notNull().default(''),
  bankAccountTitle: text('bank_account_title').notNull().default(''),
  bankAccountNumber: text('bank_account_number').notNull().default(''),
  bankIban: text('bank_iban').notNull().default(''),
  supportEmail: text('support_email').notNull().default(''),
  supportWhatsapp: text('support_whatsapp').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  adminId: integer('admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
  adminEmail: text('admin_email').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id'),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  payments: many(payments),
  subscriptions: many(subscriptions),
  downloads: many(downloads),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  books: many(books),
}));

export const booksRelations = relations(books, ({ one, many }) => ({
  category: one(categories, {
    fields: [books.categoryId],
    references: [categories.id],
  }),
  downloads: many(downloads),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  user: one(users, {
    fields: [payments.userId],
    references: [users.id],
  }),
  reviewedByAdmin: one(adminUsers, {
    fields: [payments.reviewedByAdminId],
    references: [adminUsers.id],
  }),
  subscription: one(subscriptions, {
    fields: [payments.id],
    references: [subscriptions.paymentId],
  }),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one, many }) => ({
  user: one(users, {
    fields: [subscriptions.userId],
    references: [users.id],
  }),
  payment: one(payments, {
    fields: [subscriptions.paymentId],
    references: [payments.id],
  }),
  downloads: many(downloads),
}));

export const downloadsRelations = relations(downloads, ({ one }) => ({
  user: one(users, {
    fields: [downloads.userId],
    references: [users.id],
  }),
  book: one(books, {
    fields: [downloads.bookId],
    references: [books.id],
  }),
  subscription: one(subscriptions, {
    fields: [downloads.subscriptionId],
    references: [subscriptions.id],
  }),
}));
