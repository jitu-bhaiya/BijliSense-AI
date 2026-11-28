import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.ts';
import { db } from '../db/index.ts';

export interface AuthRequest extends Request {
  userId?: string;
  userEmail?: string;
  userRole?: 'user' | 'admin';
  tokenJti?: string;
  tokenExp?: number;
}

interface TokenPayload {
  sub: string;
  email: string;
  role?: 'user' | 'admin';
  jti: string;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signAuthToken(userId: string, email: string, role: 'user' | 'admin' = 'user'): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: TokenPayload = {
    sub: userId,
    email,
    role,
    jti: crypto.randomUUID(),
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${header}.${encodedPayload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${encodedPayload}.${signature}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, encodedPayload, signature] = parts;
    const expectedSig = crypto
      .createHmac('sha256', env.jwtSecret)
      .update(`${header}.${encodedPayload}`)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(encodedPayload)) as TokenPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.exp || payload.exp < nowSec) {
      return null;
    }
    const revokedRow = db
      .prepare('SELECT jti FROM revoked_tokens WHERE jti = ?')
      .get(payload.jti) as { jti: string } | undefined;
    if (revokedRow) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function revokeToken(jti: string, expiresAtSec?: number): void {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = expiresAtSec && expiresAtSec > nowSec ? expiresAtSec : nowSec + 60 * 60 * 24 * 7;
  db.prepare('INSERT OR IGNORE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)').run(jti, exp);
  db.prepare('DELETE FROM revoked_tokens WHERE expires_at < ?').run(nowSec);
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const user = db.prepare('SELECT id, email, phone, role FROM users WHERE id = ?').get(payload.sub) as
    | { id: string; email: string | null; phone: string | null; role: string }
    | undefined;
  if (!user) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }

  const effectiveRole: 'user' | 'admin' =
    user.role === 'admin' || payload.role === 'admin' ? 'admin' : 'user';

  req.userId = user.id;
  req.userEmail = user.email || user.phone || user.id;
  req.userRole = effectiveRole;
  req.tokenJti = payload.jti;
  req.tokenExp = payload.exp;
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.userRole !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}
