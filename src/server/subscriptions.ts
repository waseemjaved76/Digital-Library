import { and, desc, eq, gt, lte } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { auditLogs, payments, subscriptions, websiteSettings } from '../db/schema.ts';

export async function expireOverdueSubscriptions(userId?: number): Promise<void> {
  const now = new Date();
  const condition = userId
    ? and(eq(subscriptions.userId, userId), eq(subscriptions.status, 'active'), lte(subscriptions.expiresAt, now))
    : and(eq(subscriptions.status, 'active'), lte(subscriptions.expiresAt, now));

  await db.update(subscriptions).set({ status: 'expired' }).where(condition);
}

export async function getActiveSubscriptionForUser(userId: number) {
  await expireOverdueSubscriptions(userId);
  const now = new Date();
  const rows = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        eq(subscriptions.status, 'active'),
        gt(subscriptions.expiresAt, now)
      )
    )
    .orderBy(desc(subscriptions.expiresAt))
    .limit(1);

  return rows[0] ?? null;
}

export async function getUserSubscriptionSummary(userId: number) {
  await expireOverdueSubscriptions(userId);
  const now = new Date();

  const activeRows = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        eq(subscriptions.status, 'active'),
        gt(subscriptions.expiresAt, now)
      )
    )
    .orderBy(desc(subscriptions.expiresAt))
    .limit(1);

  const latestSubRows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  const userPayments = await db
    .select()
    .from(payments)
    .where(eq(payments.userId, userId))
    .orderBy(desc(payments.createdAt));

  const activeSub = activeRows[0] ?? null;
  const latestSub = latestSubRows[0] ?? null;
  const latestPayment = userPayments[0] ?? null;

  let expiringSoon = false;
  let daysRemaining = 0;

  if (activeSub) {
    const diffMs = activeSub.expiresAt.getTime() - now.getTime();
    daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    expiringSoon = daysRemaining <= 3;
  }

  return {
    activeSubscription: activeSub,
    latestSubscription: latestSub,
    latestPayment,
    payments: userPayments,
    expiringSoon,
    daysRemaining,
  };
}

export async function getPublicWebsiteSettings() {
  const rows = await db.select().from(websiteSettings).limit(1);
  if (rows[0]) return rows[0];

  const inserted = await db
    .insert(websiteSettings)
    .values({
      siteName: 'Digital Books Library',
      currency: 'PKR',
      subscriptionFeePkr: 500,
      subscriptionDurationDays: 30,
    })
    .returning();
  return inserted[0];
}

export async function recordAdminAuditLog(params: {
  adminId?: number | null;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId?: string | number | null;
  details?: string;
}) {
  await db.insert(auditLogs).values({
    adminId: params.adminId ?? null,
    adminEmail: params.adminEmail,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId !== undefined && params.targetId !== null ? String(params.targetId) : null,
    details: params.details ?? null,
  });
}
