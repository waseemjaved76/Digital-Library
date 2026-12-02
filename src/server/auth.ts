import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { adminUsers, sessions, users } from '../db/schema.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SECRET;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (expectedBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(expectedBuf, derived);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createSessionToken(params: {
  userId?: number;
  adminId?: number;
  role: 'user' | 'admin';
  ttlDays?: number;
}): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const ttlMs = (params.ttlDays ?? 7) * 24 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);

  await db.insert(sessions).values({
    tokenHash,
    userId: params.userId ?? null,
    adminId: params.adminId ?? null,
    role: params.role,
    expiresAt,
  });

  return rawToken;
}

export async function revokeSessionToken(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
}

export interface DownloadTokenPayload {
  userId: number;
  bookId: number;
  subscriptionId: number;
  exp: number;
}

export function createSignedDownloadToken(payload: Omit<DownloadTokenPayload, 'exp'>): string {
  const fullPayload: DownloadTokenPayload = {
    ...payload,
    exp: Date.now() + 120 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedDownloadToken(token: string): DownloadTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as DownloadTokenPayload;
    if (
      typeof decoded.userId !== 'number' ||
      typeof decoded.bookId !== 'number' ||
      typeof decoded.subscriptionId !== 'number' ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }
    if (decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function getOrCreateGoogleUser(uid: string, email: string, fullName: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const safeName = fullName.trim() || normalizedEmail.split('@')[0] || 'Library Member';

  const existingByEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existingByEmail.length > 0) {
    const updated = await db
      .update(users)
      .set({
        uid,
        fullName: existingByEmail[0].fullName || safeName,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existingByEmail[0].id))
      .returning();
    return updated[0];
  }

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: normalizedEmail,
      fullName: safeName,
      authProvider: 'google',
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email: normalizedEmail,
        updatedAt: new Date(),
      },
    })
    .returning();

  return inserted[0];
}

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  mobileNumber: string | null;
  authProvider: string;
  isActive: boolean;
  createdAt: Date;
}

export interface AuthenticatedAdmin {
  id: number;
  email: string;
  fullName: string;
  role: string;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  authAdmin?: AuthenticatedAdmin;
  rawToken?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export async function requireUser(req: AuthRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  req.rawToken = token;

  try {
    // 1. Check local session token first
    const tokenHash = hashToken(token);
    const sessionRows = await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.tokenHash, tokenHash), eq(sessions.role, 'user'), gt(sessions.expiresAt, new Date())))
      .limit(1);

    if (sessionRows.length > 0 && sessionRows[0].userId) {
      const userRows = await db
        .select()
        .from(users)
        .where(eq(users.id, sessionRows[0].userId))
        .limit(1);

      if (userRows.length === 0 || !userRows[0].isActive) {
        return res.status(401).json({ error: 'Account not found or inactive.' });
      }

      const u = userRows[0];
      req.authUser = {
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: u.fullName,
        mobileNumber: u.mobileNumber,
        authProvider: u.authProvider,
        isActive: u.isActive,
        createdAt: u.createdAt,
      };
      return next();
    }

    // 2. Fallback to Firebase ID Token verification
    if (token.includes('.')) {
      const decoded = await adminAuth.verifyIdToken(token);
      if (!decoded.email) {
        return res.status(401).json({ error: 'Authenticated Google account has no email address.' });
      }
      const user = await getOrCreateGoogleUser(
        decoded.uid,
        decoded.email,
        decoded.name || decoded.email.split('@')[0]
      );
      if (!user.isActive) {
        return res.status(403).json({ error: 'This account has been deactivated.' });
      }
      req.authUser = {
        id: user.id,
        uid: user.uid,
        email: user.email,
        fullName: user.fullName,
        mobileNumber: user.mobileNumber,
        authProvider: user.authProvider,
        isActive: user.isActive,
        createdAt: user.createdAt,
      };
      return next();
    }

    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  } catch (err) {
    console.error('User authentication failed:', err);
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export async function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Administrator authentication required.' });
  }

  req.rawToken = token;

  try {
    // 1. Check admin session token
    const tokenHash = hashToken(token);
    const sessionRows = await db
      .select()
      .from(sessions)
      .where(and(eq(sessions.tokenHash, tokenHash), eq(sessions.role, 'admin'), gt(sessions.expiresAt, new Date())))
      .limit(1);

    if (sessionRows.length > 0 && sessionRows[0].adminId) {
      const adminRows = await db
        .select()
        .from(adminUsers)
        .where(and(eq(adminUsers.id, sessionRows[0].adminId), eq(adminUsers.isActive, true)))
        .limit(1);

      if (adminRows.length > 0) {
        req.authAdmin = {
          id: adminRows[0].id,
          email: adminRows[0].email,
          fullName: adminRows[0].fullName,
          role: adminRows[0].role,
        };
        return next();
      }
    }

    // 2. Check Firebase ID token matching an active admin_users record or configured ADMIN_EMAIL
    if (token.includes('.')) {
      const decoded = await adminAuth.verifyIdToken(token);
      if (decoded.email) {
        const emailLower = decoded.email.trim().toLowerCase();
        const existingAdmins = await db
          .select()
          .from(adminUsers)
          .where(and(eq(adminUsers.email, emailLower), eq(adminUsers.isActive, true)))
          .limit(1);

        if (existingAdmins.length > 0) {
          req.authAdmin = {
            id: existingAdmins[0].id,
            email: existingAdmins[0].email,
            fullName: existingAdmins[0].fullName,
            role: existingAdmins[0].role,
          };
          return next();
        }

        const envAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
        if (envAdminEmail && envAdminEmail === emailLower) {
          const inserted = await db
            .insert(adminUsers)
            .values({
              email: emailLower,
              fullName: decoded.name || 'Library Administrator',
              role: 'super_admin',
            })
            .onConflictDoUpdate({
              target: adminUsers.email,
              set: { isActive: true },
            })
            .returning();

          req.authAdmin = {
            id: inserted[0].id,
            email: inserted[0].email,
            fullName: inserted[0].fullName,
            role: inserted[0].role,
          };
          return next();
        }
      }
    }

    return res.status(403).json({ error: 'Administrator privileges required.' });
  } catch (err) {
    console.error('Admin authentication failed:', err);
    return res.status(401).json({ error: 'Invalid or expired administrator token.' });
  }
}

export function verifyConfiguredAdminPasscode(passcode: string): boolean {
  const expected = process.env.ADMIN_PASSCODE?.trim();
  if (!expected) return false;
  const a = Buffer.from(passcode);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
