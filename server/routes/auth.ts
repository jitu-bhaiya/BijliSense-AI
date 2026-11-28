import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.ts';
import { db } from '../db/index.ts';
import {
  DEMO_USER_EMAIL,
  ensureDemoHouseholdSeeded,
  ensurePrimaryAdminSeeded,
  hashPassword,
  verifyPassword,
} from '../db/seed.ts';
import { requireAuth, revokeToken, signAuthToken } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';

const router = Router();

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function normalizeIndianPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    throw new AppError('Please enter a valid 10-digit Indian mobile number.', 400, 'INVALID_PHONE');
  }
  return `+91${digits}`;
}

function timingSafeCompareText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashOtpCode(challengeId: string, code: string): string {
  return crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${challengeId}:${code}`)
    .digest('hex');
}

function maskTarget(channel: 'phone' | 'email', identifier: string): string {
  if (channel === 'phone') {
    return `${identifier.slice(0, 5)}••••${identifier.slice(-2)}`;
  }
  const [local, domain] = identifier.split('@');
  if (!domain) return identifier;
  const visible = local.slice(0, 2);
  return `${visible}•••@${domain}`;
}

function verifyOtpChallenge(challengeId: string, otp: string, expectedPurpose: 'login' | 'register') {
  const challenge = db
    .prepare(
      `SELECT id, channel, identifier, purpose, code_hash, attempts, expires_at, used_at
       FROM otp_challenges WHERE id = ?`
    )
    .get(challengeId) as
    | {
        id: string;
        channel: 'phone' | 'email';
        identifier: string;
        purpose: 'login' | 'register';
        code_hash: string;
        attempts: number;
        expires_at: string;
        used_at: string | null;
      }
    | undefined;

  if (!challenge || challenge.purpose !== expectedPurpose) {
    throw new AppError('OTP session not found. Please request a new OTP.', 400, 'INVALID_OTP_CHALLENGE');
  }
  if (challenge.used_at) {
    throw new AppError('This OTP has already been used. Please request a new one.', 400, 'OTP_ALREADY_USED');
  }
  if (new Date(challenge.expires_at).getTime() < Date.now()) {
    throw new AppError('OTP has expired. Please request a new OTP.', 400, 'OTP_EXPIRED');
  }
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
    throw new AppError('Too many wrong OTP attempts. Please request a new OTP.', 429, 'OTP_LOCKED');
  }

  const submittedHash = hashOtpCode(challenge.id, otp.trim());
  const expectedBuf = Buffer.from(challenge.code_hash, 'hex');
  const submittedBuf = Buffer.from(submittedHash, 'hex');
  const matches = expectedBuf.length === submittedBuf.length && crypto.timingSafeEqual(expectedBuf, submittedBuf);

  if (!matches) {
    db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(challenge.id);
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (challenge.attempts + 1));
    throw new AppError(
      remaining > 0 ? `Invalid OTP. ${remaining} attempts remaining.` : 'Too many wrong OTP attempts. Request a new OTP.',
      401,
      'INVALID_OTP'
    );
  }

  db.prepare("UPDATE otp_challenges SET used_at = datetime('now') WHERE id = ?").run(challenge.id);
  return challenge;
}

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(150),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(20).optional().default(''),
  state: z.string().trim().min(2).max(80).default('Maharashtra'),
  city: z.string().trim().min(2).max(80).default('Pune'),
  electricityProvider: z.string().trim().max(80).optional().default(''),
  familyMembers: z.coerce.number().int().min(1).max(20).default(4),
  preferredLanguage: z.enum(['en', 'hi']).default('en'),
});

const loginSchema = z
  .object({
    identifier: z.string().trim().min(2).max(150).optional(),
    email: z.string().trim().min(2).max(150).optional(),
    password: z.string().min(1),
  })
  .refine((val) => Boolean((val.identifier || val.email || '').trim()), {
    message: 'Email, mobile number, or Admin ID is required',
  });

const otpRequestSchema = z.object({
  channel: z.enum(['phone', 'email']),
  identifier: z.string().trim().min(4).max(150),
  purpose: z.enum(['login', 'register']),
});

const otpLoginSchema = z.object({
  challengeId: z.string().uuid(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
  fullName: z.string().trim().max(100).optional(),
  preferredLanguage: z.enum(['en', 'hi']).optional(),
});

const otpRegisterSchema = z.object({
  challengeId: z.string().uuid(),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
  fullName: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(80).default('Maharashtra'),
  city: z.string().trim().min(2).max(80).default('Pune'),
  electricityProvider: z.string().trim().max(80).optional().default(''),
  familyMembers: z.coerce.number().int().min(1).max(20).default(4),
  preferredLanguage: z.enum(['en', 'hi']).default('en'),
});

const forgotSchema = z.object({
  email: z.string().trim().email(),
});

const resetSchema = z.object({
  token: z.string().trim().min(16),
  newPassword: z.string().min(8).max(128),
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  preferredLanguage: z.enum(['en', 'hi']),
  state: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  electricityProvider: z.string().trim().max(80).optional().default(''),
  familyMembers: z.coerce.number().int().min(1).max(20),
  homeType: z.string().trim().min(2).max(80),
  rooftopAreaSqft: z.coerce.number().min(0).max(50000).nullable().optional(),
  roofType: z.string().trim().max(80).optional().default('Flat RCC Concrete'),
});

function fetchUserWithProfile(userId: string) {
  const user = db
    .prepare('SELECT id, email, phone, full_name, preferred_language, role, is_demo, created_at FROM users WHERE id = ?')
    .get(userId) as
    | {
        id: string;
        email: string | null;
        phone: string | null;
        full_name: string;
        preferred_language: 'en' | 'hi';
        role: string;
        is_demo: number;
        created_at: string;
      }
    | undefined;

  if (!user) return null;

  const profile = db
    .prepare(
      'SELECT state, city, electricity_provider, family_members, home_type, rooftop_area_sqft, roof_type, updated_at FROM user_profiles WHERE user_id = ?'
    )
    .get(userId) as
    | {
        state: string;
        city: string;
        electricity_provider: string | null;
        family_members: number;
        home_type: string;
        rooftop_area_sqft: number | null;
        roof_type: string | null;
        updated_at: string;
      }
    | undefined;

  return {
    id: user.id,
    email: user.email || '',
    phone: user.phone || null,
    fullName: user.full_name,
    preferredLanguage: user.preferred_language,
    role: (user.role === 'admin' ? 'admin' : 'user') as 'user' | 'admin',
    isDemo: user.is_demo === 1,
    createdAt: user.created_at,
    profile: profile
      ? {
          state: profile.state,
          city: profile.city,
          electricityProvider: profile.electricity_provider || '',
          familyMembers: profile.family_members,
          homeType: profile.home_type,
          rooftopAreaSqft: profile.rooftop_area_sqft,
          roofType: profile.roof_type || 'Flat RCC Concrete',
          updatedAt: profile.updated_at,
        }
      : null,
  };
}

router.post('/otp/request', (req, res, next) => {
  try {
    const data = otpRequestSchema.parse(req.body);
    let normalizedIdentifier: string;

    if (data.channel === 'phone') {
      normalizedIdentifier = normalizeIndianPhone(data.identifier);
    } else {
      const emailCheck = z.string().trim().email().max(150).safeParse(data.identifier);
      if (!emailCheck.success) {
        throw new AppError('Please enter a valid email address.', 400, 'INVALID_EMAIL');
      }
      normalizedIdentifier = emailCheck.data.toLowerCase();
    }

    const existingUser =
      data.channel === 'phone'
        ? (db.prepare('SELECT id, is_demo FROM users WHERE phone = ?').get(normalizedIdentifier) as
            | { id: string; is_demo: number }
            | undefined)
        : (db.prepare('SELECT id, is_demo FROM users WHERE email = ?').get(normalizedIdentifier) as
            | { id: string; is_demo: number }
            | undefined);

    if (data.purpose === 'login') {
      if (existingUser?.is_demo === 1) {
        throw new AppError(
          'Please use the "Open Demo Household Account" button to access the shared demo account.',
          400,
          'DEMO_USE_BUTTON'
        );
      }
    } else if (existingUser) {
      throw new AppError(
        data.channel === 'phone'
          ? 'An account with this mobile number already exists. Please sign in.'
          : 'An account with this email already exists. Please sign in.',
        409,
        'ACCOUNT_EXISTS'
      );
    }

    const recentChallenge = db
      .prepare(
        `SELECT created_at FROM otp_challenges
         WHERE channel = ? AND identifier = ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(data.channel, normalizedIdentifier) as { created_at: string } | undefined;

    if (recentChallenge) {
      const createdMs = new Date(`${recentChallenge.created_at.replace(' ', 'T')}Z`).getTime();
      if (Date.now() - createdMs < OTP_RESEND_COOLDOWN_MS) {
        throw new AppError('Please wait 30 seconds before requesting another OTP.', 429, 'OTP_COOLDOWN');
      }
    }

    const recentWindowCount = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM otp_challenges
         WHERE channel = ? AND identifier = ? AND created_at >= datetime('now', '-15 minutes')`
      )
      .get(data.channel, normalizedIdentifier) as { cnt: number };

    if ((recentWindowCount?.cnt || 0) >= 5) {
      throw new AppError('Too many OTP requests. Please try again after 15 minutes.', 429, 'OTP_RATE_LIMIT');
    }

    db.prepare(
      `UPDATE otp_challenges SET used_at = datetime('now')
       WHERE channel = ? AND identifier = ? AND used_at IS NULL`
    ).run(data.channel, normalizedIdentifier);

    const challengeId = crypto.randomUUID();
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(challengeId, otpCode);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

    db.prepare(
      `INSERT INTO otp_challenges (id, channel, identifier, purpose, code_hash, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(challengeId, data.channel, normalizedIdentifier, data.purpose, codeHash, expiresAt);

    const isNewUser = !existingUser;

    res.json({
      challengeId,
      channel: data.channel,
      maskedTarget: maskTarget(data.channel, normalizedIdentifier),
      expiresInSeconds: 600,
      deliveryMode: 'preview',
      previewOtp: otpCode,
      isNewUser,
      message: `6-digit OTP sent to ${maskTarget(data.channel, normalizedIdentifier)}.`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/otp/login', (req, res, next) => {
  try {
    const data = otpLoginSchema.parse(req.body);
    const challenge = verifyOtpChallenge(data.challengeId, data.otp, 'login');

    const row =
      challenge.channel === 'phone'
        ? (db
            .prepare('SELECT id, email, phone, role FROM users WHERE phone = ?')
            .get(challenge.identifier) as
            | { id: string; email: string | null; phone: string | null; role: string }
            | undefined)
        : (db
            .prepare('SELECT id, email, phone, role FROM users WHERE email = ?')
            .get(challenge.identifier) as
            | { id: string; email: string | null; phone: string | null; role: string }
            | undefined);

    if (!row) {
      const userId = crypto.randomUUID();
      const profileId = crypto.randomUUID();
      const emailVal = challenge.channel === 'email' ? challenge.identifier : null;
      const phoneVal = challenge.channel === 'phone' ? challenge.identifier : null;
      const defaultName =
        data.fullName && data.fullName.trim().length >= 2
          ? data.fullName.trim()
          : challenge.channel === 'phone'
            ? `User ${challenge.identifier.slice(-4)}`
            : challenge.identifier.split('@')[0] || 'Household User';
      const preferredLanguage = data.preferredLanguage || 'en';
      const internalSecret = hashPassword(crypto.randomBytes(24).toString('hex'));

      db.prepare(`
        INSERT INTO users (id, email, phone, password_hash, full_name, preferred_language, role, is_demo)
        VALUES (?, ?, ?, ?, ?, ?, 'user', 0)
      `).run(userId, emailVal, phoneVal, internalSecret, defaultName, preferredLanguage);

      db.prepare(`
        INSERT INTO user_profiles (id, user_id, state, city, electricity_provider, family_members)
        VALUES (?, ?, 'Maharashtra', 'Pune', '', 4)
      `).run(profileId, userId);

      const token = signAuthToken(userId, emailVal || phoneVal || userId, 'user');
      const user = fetchUserWithProfile(userId);
      res.status(201).json({ token, user, isNewAccount: true });
      return;
    }

    const role = row.role === 'admin' ? 'admin' : 'user';
    const token = signAuthToken(row.id, row.email || row.phone || row.id, role);
    const user = fetchUserWithProfile(row.id);
    res.json({ token, user, isNewAccount: false });
  } catch (err) {
    next(err);
  }
});

router.post('/otp/register', (req, res, next) => {
  try {
    const data = otpRegisterSchema.parse(req.body);
    const challenge = verifyOtpChallenge(data.challengeId, data.otp, 'register');

    const emailVal = challenge.channel === 'email' ? challenge.identifier : null;
    const phoneVal = challenge.channel === 'phone' ? challenge.identifier : null;

    if (emailVal && db.prepare('SELECT id FROM users WHERE email = ?').get(emailVal)) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }
    if (phoneVal && db.prepare('SELECT id FROM users WHERE phone = ?').get(phoneVal)) {
      throw new AppError('An account with this mobile number already exists.', 409, 'PHONE_EXISTS');
    }

    const userId = crypto.randomUUID();
    const profileId = crypto.randomUUID();
    const internalSecret = hashPassword(crypto.randomBytes(24).toString('hex'));

    db.prepare(`
      INSERT INTO users (id, email, phone, password_hash, full_name, preferred_language, role, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, 'user', 0)
    `).run(userId, emailVal, phoneVal, internalSecret, data.fullName, data.preferredLanguage);

    db.prepare(`
      INSERT INTO user_profiles (id, user_id, state, city, electricity_provider, family_members)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(profileId, userId, data.state, data.city, data.electricityProvider || '', data.familyMembers);

    const token = signAuthToken(userId, emailVal || phoneVal || userId, 'user');
    const user = fetchUserWithProfile(userId);
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/register', (req, res, next) => {
  try {
    const data = registerSchema.parse(req.body);
    const normalizedEmail = data.email.toLowerCase();
    const normalizedPhone = data.phone.trim() ? normalizeIndianPhone(data.phone) : null;

    const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existingEmail) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    if (normalizedPhone) {
      const existingPhone = db.prepare('SELECT id FROM users WHERE phone = ?').get(normalizedPhone);
      if (existingPhone) {
        throw new AppError('An account with this mobile number already exists.', 409, 'PHONE_EXISTS');
      }
    }

    const userId = crypto.randomUUID();
    const profileId = crypto.randomUUID();
    const passwordHash = hashPassword(data.password);

    db.prepare(`
      INSERT INTO users (id, email, phone, password_hash, full_name, preferred_language, role, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, 'user', 0)
    `).run(userId, normalizedEmail, normalizedPhone, passwordHash, data.fullName, data.preferredLanguage);

    db.prepare(`
      INSERT INTO user_profiles (id, user_id, state, city, electricity_provider, family_members)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(profileId, userId, data.state, data.city, data.electricityProvider || '', data.familyMembers);

    const token = signAuthToken(userId, normalizedEmail, 'user');
    const user = fetchUserWithProfile(userId);
    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const rawIdentifier = (data.identifier || data.email || '').trim();

    if (
      env.adminId &&
      env.adminPassword &&
      rawIdentifier.toLowerCase() === env.adminId.toLowerCase()
    ) {
      if (!timingSafeCompareText(data.password, env.adminPassword)) {
        throw new AppError('Invalid ID, email, or password.', 401, 'INVALID_CREDENTIALS');
      }
      const adminRow = ensurePrimaryAdminSeeded(env.adminId, env.adminPassword);
      const token = signAuthToken(adminRow.id, adminRow.email, 'admin');
      const user = fetchUserWithProfile(adminRow.id);
      res.json({ token, user });
      return;
    }

    let row:
      | { id: string; email: string | null; phone: string | null; password_hash: string; role: string }
      | undefined;

    if (rawIdentifier.includes('@')) {
      row = db
        .prepare('SELECT id, email, phone, password_hash, role FROM users WHERE lower(email) = ?')
        .get(rawIdentifier.toLowerCase()) as typeof row;
    } else {
      const digitsOnly = rawIdentifier.replace(/\D/g, '');
      if (digitsOnly.length >= 10 && digitsOnly.length <= 12) {
        try {
          const normalizedPhone = normalizeIndianPhone(rawIdentifier);
          row = db
            .prepare('SELECT id, email, phone, password_hash, role FROM users WHERE phone = ?')
            .get(normalizedPhone) as typeof row;
        } catch {
          row = undefined;
        }
      }
      if (!row) {
        row = db
          .prepare('SELECT id, email, phone, password_hash, role FROM users WHERE lower(email) = ?')
          .get(rawIdentifier.toLowerCase()) as typeof row;
      }
    }

    if (!row || !verifyPassword(data.password, row.password_hash)) {
      throw new AppError('Invalid ID, email, or password.', 401, 'INVALID_CREDENTIALS');
    }

    const role = row.role === 'admin' ? 'admin' : 'user';
    const token = signAuthToken(row.id, row.email || row.phone || row.id, role);
    const user = fetchUserWithProfile(row.id);
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/demo', (_req, res, next) => {
  try {
    const demoUserId = ensureDemoHouseholdSeeded();
    const token = signAuthToken(demoUserId, DEMO_USER_EMAIL, 'user');
    const user = fetchUserWithProfile(demoUserId);
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

const firebaseLoginSchema = z.object({
  idToken: z.string().min(20),
  preferredLanguage: z.enum(['en', 'hi']).optional().default('en'),
});

router.post('/firebase-login', async (req, res, next) => {
  try {
    const { idToken, preferredLanguage } = firebaseLoginSchema.parse(req.body);
    const fs = await import('node:fs');
    const path = await import('node:path');
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) {
      throw new AppError('Firebase configuration is missing on the server.', 503, 'FIREBASE_NOT_CONFIGURED');
    }
    const fbCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
    if (!fbCfg.apiKey) {
      throw new AppError('Firebase API key is missing.', 503, 'FIREBASE_KEY_MISSING');
    }

    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbCfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    const verifyData = (await verifyRes.json().catch(() => ({}))) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
      }>;
      error?: { message?: string };
    };

    const fbUser = verifyData.users?.[0];
    if (!verifyRes.ok || !fbUser?.email || !fbUser?.localId) {
      throw new AppError(
        verifyData.error?.message || 'Unable to verify Google sign-in token.',
        401,
        'INVALID_FIREBASE_TOKEN'
      );
    }

    const normalizedEmail = fbUser.email.trim().toLowerCase();
    const displayName = (fbUser.displayName || normalizedEmail.split('@')[0] || 'Google User').trim().slice(0, 100);

    const existing = db
      .prepare('SELECT id, email, role FROM users WHERE lower(email) = ?')
      .get(normalizedEmail) as { id: string; email: string | null; role: string } | undefined;

    let userId: string;
    let role: 'user' | 'admin' = 'user';

    if (existing) {
      userId = existing.id;
      role = existing.role === 'admin' ? 'admin' : 'user';
    } else {
      userId = crypto.randomUUID();
      const profileId = crypto.randomUUID();
      const internalSecret = hashPassword(crypto.randomBytes(24).toString('hex'));

      db.prepare(`
        INSERT INTO users (id, email, phone, password_hash, full_name, preferred_language, role, is_demo)
        VALUES (?, ?, NULL, ?, ?, ?, 'user', 0)
      `).run(userId, normalizedEmail, internalSecret, displayName, preferredLanguage);

      db.prepare(`
        INSERT INTO user_profiles (id, user_id, state, city, electricity_provider, family_members)
        VALUES (?, ?, 'Maharashtra', 'Pune', '', 4)
      `).run(profileId, userId);
    }

    const token = signAuthToken(userId, normalizedEmail, role);
    const user = fetchUserWithProfile(userId);
    res.json({ token, user, firebaseUid: fbUser.localId });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireAuth, (req: AuthRequest, res) => {
  if (req.tokenJti) {
    revokeToken(req.tokenJti, req.tokenExp);
  }
  res.json({ message: 'Signed out successfully.' });
});

router.post('/forgot-password', (req, res, next) => {
  try {
    const { email } = forgotSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase();

    const user = db
      .prepare('SELECT id, is_demo FROM users WHERE email = ?')
      .get(normalizedEmail) as { id: string; is_demo: number } | undefined;

    if (!user || user.is_demo === 1) {
      res.json({
        message: 'If an account matches this email, a password reset link has been prepared.',
      });
      return;
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    db.prepare(`
      INSERT INTO password_resets (id, user_id, token_hash, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(crypto.randomUUID(), user.id, tokenHash, expiresAt);

    res.json({
      message: 'Password reset link generated. Use it within 30 minutes.',
      previewResetToken: rawToken,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', (req, res, next) => {
  try {
    const { token, newPassword } = resetSchema.parse(req.body);
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const resetRow = db
      .prepare('SELECT id, user_id, expires_at, used_at FROM password_resets WHERE token_hash = ?')
      .get(tokenHash) as
      | { id: string; user_id: string; expires_at: string; used_at: string | null }
      | undefined;

    if (!resetRow || resetRow.used_at || new Date(resetRow.expires_at).getTime() < Date.now()) {
      throw new AppError('Reset token is invalid or expired.', 400, 'INVALID_RESET_TOKEN');
    }

    const newHash = hashPassword(newPassword);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(
      newHash,
      resetRow.user_id
    );
    db.prepare("UPDATE password_resets SET used_at = datetime('now') WHERE id = ?").run(resetRow.id);

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req: AuthRequest, res) => {
  const user = fetchUserWithProfile(req.userId!);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user });
});

router.put('/profile', requireAuth, (req: AuthRequest, res, next) => {
  try {
    const data = profileUpdateSchema.parse(req.body);

    db.prepare(
      "UPDATE users SET full_name = ?, preferred_language = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(data.fullName, data.preferredLanguage, req.userId!);

    db.prepare(`
      UPDATE user_profiles
      SET state = ?, city = ?, electricity_provider = ?, family_members = ?,
          home_type = ?, rooftop_area_sqft = ?, roof_type = ?, updated_at = datetime('now')
      WHERE user_id = ?
    `).run(
      data.state,
      data.city,
      data.electricityProvider || '',
      data.familyMembers,
      data.homeType,
      data.rooftopAreaSqft ?? null,
      data.roofType || 'Flat RCC Concrete',
      req.userId!
    );

    const user = fetchUserWithProfile(req.userId!);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

export default router;
