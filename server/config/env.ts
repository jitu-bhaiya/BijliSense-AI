import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const fallbackSecret = crypto.randomBytes(32).toString('hex');

const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

const ACTIVE_TEXT_MODEL_RE =
  /^(?:gemini-4-(?:hydrogen|neon|carbon|argon)|gemini-3\.1-(?:flash-lite|pro-preview)|gemini-2\.5-(?:flash|pro)(?:-(?!image|tts|live|transcribe|embedding)[a-z0-9-]+)?)$/i;

export function sanitizeGeminiModel(rawValue?: string): string {
  const defaultModel = 'gemini-4-hydrogen';
  if (!rawValue) return defaultModel;

  let cleaned = rawValue.trim();
  if (cleaned.toUpperCase().startsWith('GEMINI_MODEL=')) {
    cleaned = cleaned.slice('GEMINI_MODEL='.length).trim();
  }
  cleaned = cleaned.replace(/^["'`]+|["'`]+$/g, '').trim();
  if (cleaned.toLowerCase().startsWith('models/')) {
    cleaned = cleaned.slice('models/'.length).trim();
  }

  if (
    !cleaned ||
    cleaned === 'MY_GEMINI_MODEL' ||
    DEPRECATED_MODELS.has(cleaned.toLowerCase()) ||
    !ACTIVE_TEXT_MODEL_RE.test(cleaned)
  ) {
    return defaultModel;
  }

  return cleaned.toLowerCase();
}

export const env = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: sanitizeGeminiModel(process.env.GEMINI_MODEL),
  jwtSecret: process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : fallbackSecret,
  frontendUrl: process.env.FRONTEND_URL || '',
  appUrl: process.env.APP_URL || '',
  adminId: process.env.ADMIN_ID ? process.env.ADMIN_ID.trim() : '',
  adminPassword: process.env.ADMIN_PASSWORD ? process.env.ADMIN_PASSWORD.trim() : '',
  adminPasscode: process.env.ADMIN_PASSCODE ? process.env.ADMIN_PASSCODE.trim() : '',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID ? process.env.RAZORPAY_KEY_ID.trim() : '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ? process.env.RAZORPAY_KEY_SECRET.trim() : '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ? process.env.RAZORPAY_WEBHOOK_SECRET.trim() : '',
  bbpsBillerApiUrl: process.env.BBPS_BILLER_API_URL ? process.env.BBPS_BILLER_API_URL.trim() : '',
  bbpsBillerApiKey: process.env.BBPS_BILLER_API_KEY ? process.env.BBPS_BILLER_API_KEY.trim() : '',
  bbpsOtpVerifyUrl: process.env.BBPS_OTP_VERIFY_URL ? process.env.BBPS_OTP_VERIFY_URL.trim() : '',
};
