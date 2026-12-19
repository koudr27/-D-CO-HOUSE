import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import pkg from 'pg';
import bcrypt from 'bcryptjs';
const { Pool } = pkg;

const PORT = 3000;
const connectionString = process.env.DATABASE_URL || 'postgresql://neondb_owner:npg_CRtMz75BUFiy@ep-aged-pine-bju6dflt-pooler.c-3.eu-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require';

const pool = new Pool({ connectionString });

// In-memory token store for admin authentication
const adminTokens = new Map<string, { adminId: string; email: string }>();

interface AdminRequest extends Request {
  adminUserId?: string;
  adminEmail?: string;
}

function normalizePhone(raw: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.startsWith('213')) {
    return '0' + digits.slice(3);
  }
  return digits;
}

function isValidAlgerianPhone(raw: string): boolean {
  const normalized = normalizePhone(raw);
  return /^0[567][0-9]{8}$/.test(normalized) || /^0[234][0-9]{7}$/.test(normalized);
}

function isSafeImageUrl(raw: string): boolean {
  const value = String(raw || '').trim();
  if (!value) return false;
  if (value.startsWith('/') && !value.startsWith('//')) {
    return !/[\r\n\0]/.test(value);
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const ADMIN_SESSION_COOKIE = 'deco_admin_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function setAdminSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=86400',
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearAdminSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${ADMIN_SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

async function requireAdmin(req: AdminRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[ADMIN_SESSION_COOKIE] || '';
  const token = bearerToken || cookieToken;

  if (!token) {
    res.status(401).json({ error: 'غير مصرح: يرجى تسجيل الدخول بحساب المدير أولاً.' });
    return;
  }

  // If authenticated purely via cookie on state-changing requests, verify CSRF protection
  if (!bearerToken && cookieToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const requestedWith = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const expectedHost = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
    let originMatches = false;
    if (origin && expectedHost) {
      try {
        originMatches = new URL(origin).host === expectedHost;
      } catch {
        originMatches = false;
      }
    }
    if (requestedWith !== 'XMLHttpRequest' && !originMatches) {
      res.status(403).json({ error: 'CSRF check failed' });
      return;
    }
  }

  const session = adminTokens.get(token);
  if (!session) {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' });
    return;
  }

  req.adminUserId = session.adminId;
  req.adminEmail = session.email;
  next();
}

interface WhatsAppSendResult {
  status: 'sent' | 'failed' | 'skipped_unconfigured';
  error_message: string | null;
  provider_response?: unknown;
}

async function sendWhatsAppOrderNotification(
  order: {
    order_number: string;
    customer_first_name: string;
    customer_last_name: string;
    customer_phone: string;
    wilaya_name: string;
    commune: string;
    delivery_method: string;
    address: string | null;
    delivery_fee: number;
    total_amount: number;
    items: { product_name_ar: string; quantity: number; unit_price: number }[];
  },
  recipientNumber: string
): Promise<WhatsAppSendResult> {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || '';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';

  if (!accessToken || !phoneNumberId) {
    return {
      status: 'skipped_unconfigured',
      error_message: 'WhatsApp Cloud API credentials not configured.',
    };
  }

  const toNumber = recipientNumber.replace(/[^0-9]/g, '');
  const deliveryLabel = order.delivery_method === 'home' ? 'التوصيل للمنزل' : 'مكتب شركة الشحن';
  const itemsText = order.items
    .map((item) => `• ${item.product_name_ar} × ${item.quantity} (${item.unit_price} دج)`)
    .join('\n');

  const messageBody = [
    `طلب جديد - Deco House`,
    `رقم الطلب: ${order.order_number}`,
    `الزبون: ${order.customer_first_name} ${order.customer_last_name}`,
    `الهاتف: ${order.customer_phone}`,
    `الولاية والبلدية: ${order.wilaya_name} - ${order.commune}`,
    `طريقة التوصيل: ${deliveryLabel}${order.address ? ` (${order.address})` : ''}`,
    `المنتجات:\n${itemsText}`,
    `تكلفة التوصيل: ${order.delivery_fee} دج`,
    `المبلغ الإجمالي: ${order.total_amount} دج`,
  ].join('\n');

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toNumber,
          type: 'text',
          text: { preview_url: false, body: messageBody },
        }),
      }
    );

    const data = await response.json();
    if (!response.ok) {
      return {
        status: 'failed',
        error_message: data?.error?.message || `WhatsApp API HTTP ${response.status}`,
        provider_response: data,
      };
    }

    return {
      status: 'sent',
      error_message: null,
      provider_response: data,
    };
  } catch (err) {
    return {
      status: 'failed',
      error_message: err instanceof Error ? err.message : 'Network error calling WhatsApp',
    };
  }
}

// Rate Limiter for Password Reset Requests (max 3 requests per 15 minutes per key)
const resetRateLimiter = new Map<string, { count: number; firstAttempt: number }>();
function isResetRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = resetRateLimiter.get(key);
  if (!entry) {
    resetRateLimiter.set(key, { count: 1, firstAttempt: now });
    return false;
  }
  if (now - entry.firstAttempt > 15 * 60 * 1000) {
    resetRateLimiter.set(key, { count: 1, firstAttempt: now });
    return false;
  }
  if (entry.count >= 4) {
    return true;
  }
  entry.count += 1;
  return false;
}

async function sendPasswordResetEmail(
  toEmail: string,
  resetUrl: string
): Promise<{ success: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY || '';
  const fromEmail = process.env.EMAIL_FROM || 'Deco House <onboarding@resend.dev>';

  if (!apiKey) {
    console.warn('[Resend] RESEND_API_KEY is not configured in process.env. Email sending skipped.');
    return { success: false, error: 'RESEND_API_KEY not configured' };
  }

  const htmlContent = `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8">
      <title>استعادة كلمة مرور Deco House</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FAF6F0; margin: 0; padding: 24px; color: #1C1714; }
        .card { max-width: 540px; margin: 0 auto; background: #ffffff; border: 1px solid #E6DDD0; border-radius: 16px; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
        .logo { font-size: 24px; font-weight: bold; color: #8E6345; margin-bottom: 20px; text-align: center; }
        .btn { display: inline-block; background-color: #8E6345; color: #ffffff !important; padding: 12px 28px; border-radius: 9999px; text-decoration: none; font-weight: 600; margin: 24px 0; text-align: center; }
        .footer { font-size: 12px; color: #6B5E53; border-top: 1px solid #E6DDD0; margin-top: 24px; padding-top: 16px; text-align: center; }
        .warning { background-color: #FFFBEB; border: 1px solid #FDE68A; color: #92400E; padding: 12px; border-radius: 8px; font-size: 13px; margin-top: 16px; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="logo">Deco House | ديكور هاوس</div>
        <h2 style="margin-top: 0; color: #1C1714;">طلب استعادة كلمة مرور المدير</h2>
        <p>مرحباً،</p>
        <p>تلقينا طلباً لإعادة تعيين كلمة المرور الخاصة بحساب إدارة متجر <strong>Deco House</strong>.</p>
        <p>إذا كنت أنت من قدم هذا الطلب، يرجى النقر على الزر أدناه لإكمال عملية التعيين:</p>
        <div style="text-align: center;">
          <a href="${resetUrl}" class="btn">إعادة تعيين كلمة المرور</a>
        </div>
        <p style="word-break: break-all; font-size: 12px; color: #8E6345;">أو انسخ الرابط التالي إلى متصفحك:<br><a href="${resetUrl}">${resetUrl}</a></p>
        <div class="warning">
          <strong>تنبيه أمني:</strong> هذا الرابط صالح لمدة <strong>15 دقيقة</strong> فقط، ويمكن استخدامه لمرة واحدة. إذا لم تكن أنت من طلب ذلك، يمكنك تجاهل هذه الرسالة ولن تتغير بيانات حسابك.
        </div>
        <div class="footer">
          متجر Deco House — الديكور المنزلي الفاخر في الجزائر
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject: 'استعادة كلمة مرور لوحة تحكم Deco House',
        html: htmlContent,
      }),
    });

    const resData = (await response.json()) as { message?: string; id?: string };
    if (!response.ok) {
      console.error('[Resend Error]', resData?.message || response.status);
      return { success: false, error: resData?.message || `HTTP ${response.status}` };
    }
    return { success: true };
  } catch (err) {
    console.error('[Resend Exception]', err instanceof Error ? err.message : 'Network error');
    return { success: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

// Rate Limiter for Email Change OTP Requests (max 5 requests per 15 minutes per admin/IP)
const emailChangeRateLimiter = new Map<string, { count: number; firstAttempt: number }>();
function isEmailChangeRateLimited(key: string): boolean {
  const now = Date.now();
  const entry = emailChangeRateLimiter.get(key);
  if (!entry) {
    emailChangeRateLimiter.set(key, { count: 1, firstAttempt: now });
    return false;
  }
  if (now - entry.firstAttempt > 15 * 60 * 1000) {
    emailChangeRateLimiter.set(key, { count: 1, firstAttempt: now });
    return false;
  }
  if (entry.count >= 5) {
    return true;
  }
  entry.count += 1;
  return false;
}

function isValidEmailAddress(raw: string): boolean {
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function sendEmailChangeOtpEmail(
  toEmail: string,
  otpCode: string
): Promise<{ success: boolean; error?: string; statusCode?: number; messageId?: string }> {
  const apiKey = process.env.RESEND_API_KEY || '';
  const fromEmail = process.env.EMAIL_FROM || 'Deco House <onboarding@resend.dev>';

  if (!apiKey) {
    console.warn('[Resend] RESEND_API_KEY is not configured in process.env. OTP email skipped.');
    return { success: false, error: 'RESEND_API_KEY not configured' };
  }

  const safeEmailText = toEmail.replace(/[<>&"']/g, '');
  const htmlContent = `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8">
      <title>تأكيد تغيير البريد الإلكتروني - Deco House</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #FAF6F0; margin: 0; padding: 24px; color: #1C1714; }
        .card { max-width: 540px; margin: 0 auto; background: #ffffff; border: 1px solid #E6DDD0; border-radius: 16px; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
        .logo { font-size: 24px; font-weight: bold; color: #8E6345; margin-bottom: 20px; text-align: center; }
        .otp-box { background-color: #FAF6F0; border: 2px dashed #8E6345; border-radius: 12px; padding: 18px 24px; text-align: center; margin: 24px 0; }
        .otp-code { font-family: 'Courier New', monospace; font-size: 34px; font-weight: 700; letter-spacing: 8px; color: #1C1714; direction: ltr; display: inline-block; }
        .warning { background-color: #FFFBEB; border: 1px solid #FDE68A; color: #92400E; padding: 12px; border-radius: 8px; font-size: 13px; margin-top: 16px; }
        .footer { font-size: 12px; color: #6B5E53; border-top: 1px solid #E6DDD0; margin-top: 24px; padding-top: 16px; text-align: center; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="logo">Deco House | ديكور هاوس</div>
        <h2 style="margin-top: 0; color: #1C1714;">رمز التحقق لتغيير البريد الإلكتروني</h2>
        <p>مرحباً،</p>
        <p>تم طلب اعتماد هذا البريد الإلكتروني (<span dir="ltr">${safeEmailText}</span>) كبريد جديد لحساب مدير متجر <strong>Deco House</strong>.</p>
        <p>يرجى إدخال رمز التحقق المكوّن من 6 أرقام في لوحة التحكم لإتمام التغيير:</p>
        <div class="otp-box">
          <div class="otp-code" dir="ltr">${otpCode}</div>
        </div>
        <div class="warning">
          <strong>تنبيه أمني:</strong> هذا الرمز صالح لمدة <strong>10 دقائق</strong> فقط، ويُستخدم لمرة واحدة (بحد أقصى 5 محاولات). إذا لم تطلب تغيير البريد الإلكتروني، يرجى تجاهل هذه الرسالة وتغيير كلمة المرور فوراً.
        </div>
        <div class="footer">
          متجر Deco House — الديكور المنزلي الفاخر في الجزائر
        </div>
      </div>
    </body>
    </html>
  `;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject: 'رمز التحقق لتغيير البريد الإلكتروني - Deco House',
        html: htmlContent,
      }),
    });

    const resData = (await response.json()) as { message?: string; name?: string; id?: string };
    if (!response.ok) {
      console.error('[Resend OTP Error]', response.status, resData?.message || resData?.name);
      return {
        success: false,
        statusCode: response.status,
        error: resData?.message || `HTTP ${response.status}`,
      };
    }
    console.log('[Resend OTP Sent]', { messageId: resData?.id });
    return { success: true, statusCode: response.status, messageId: resData?.id };
  } catch (err) {
    console.error('[Resend OTP Exception]', err instanceof Error ? err.message : 'Network error');
    return { success: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      database: 'Neon PostgreSQL',
      connectionConfigured: Boolean(connectionString),
      whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      resendConfigured: Boolean(process.env.RESEND_API_KEY),
      emailFromConfigured: Boolean(process.env.EMAIL_FROM),
    });
  });

  // Admin Login Endpoint
  app.post('/api/admin/login', async (req, res) => {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPassword = String(password || '');

    try {
      const dbRes = await pool.query(
        'SELECT id, email, password_hash, full_name, role FROM admins WHERE email = $1',
        [cleanEmail]
      );

      if (dbRes.rows.length === 0) {
        res.status(401).json({ error: 'بيانات الدخول غير صحيحة', code: 'INVALID_CREDENTIALS' });
        return;
      }

      const admin = dbRes.rows[0];
      const match = await bcrypt.compare(cleanPassword, admin.password_hash);
      if (!match) {
        res.status(401).json({ error: 'بيانات الدخول غير صحيحة', code: 'INVALID_CREDENTIALS' });
        return;
      }
      const token = crypto.randomBytes(32).toString('hex');
      adminTokens.set(token, { adminId: admin.id, email: admin.email });
      setAdminSessionCookie(req, res, token);

      res.json({
        token,
        user: { id: admin.id, email: admin.email, role: admin.role, full_name: admin.full_name },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'خطأ في قاعدة البيانات أثناء تسجيل الدخول' });
    }
  });

  // Verify Admin Session Endpoint
  app.get('/api/admin/me', requireAdmin, (req: AdminRequest, res) => {
    res.json({
      adminId: req.adminUserId,
      email: req.adminEmail,
      valid: true,
    });
  });

  // Admin Logout Endpoint
  app.post('/api/admin/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[ADMIN_SESSION_COOKIE] || '';
    if (bearerToken) adminTokens.delete(bearerToken);
    if (cookieToken) adminTokens.delete(cookieToken);
    clearAdminSessionCookie(req, res);
    res.json({ success: true });
  });

  // Step 1 of Email Change: Verify password, check eligibility, generate 6-digit OTP, store bcrypt hash, send via Resend
  app.post('/api/admin/email-change/request', requireAdmin, async (req: AdminRequest, res) => {
    const { newEmail, currentPassword } = req.body || {};
    const cleanNewEmail = String(newEmail || '')
      .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\s]/g, '')
      .toLowerCase();
    const cleanPassword = String(currentPassword || '');
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    if (!isValidEmailAddress(cleanNewEmail)) {
      res.status(400).json({
        error: 'يرجى إدخال بريد إلكتروني صحيح.',
        code: 'INVALID_EMAIL',
      });
      return;
    }

    if (!cleanPassword) {
      res.status(400).json({
        error: 'كلمة المرور الحالية مطلوبة لتغيير البريد الإلكتروني.',
        code: 'PASSWORD_REQUIRED',
      });
      return;
    }

    const adminId = req.adminUserId!;

    if (isEmailChangeRateLimited(`admin:${adminId}`) || isEmailChangeRateLimited(`ip:${clientIp}`)) {
      res.status(429).json({
        error: 'تم تجاوز الحد المسموح به لطلبات تغيير البريد. يرجى الانتظار 15 دقيقة.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    try {
      const adminRes = await pool.query(
        'SELECT id, email, password_hash FROM admins WHERE id = $1 LIMIT 1',
        [adminId]
      );
      if (adminRes.rows.length === 0) {
        res.status(404).json({ error: 'حساب المدير غير موجود.' });
        return;
      }

      const admin = adminRes.rows[0];
      const passwordMatch = await bcrypt.compare(cleanPassword, admin.password_hash);
      if (!passwordMatch) {
        res.status(401).json({
          error: 'كلمة المرور الحالية غير صحيحة.',
          code: 'WRONG_CURRENT_PASSWORD',
        });
        return;
      }

      if (cleanNewEmail === String(admin.email || '').trim().toLowerCase()) {
        res.status(400).json({
          error: 'البريد الإلكتروني الجديد مطابق للبريد الحالي.',
          code: 'SAME_EMAIL',
        });
        return;
      }

      // Check 60-second resend cooldown before revealing or generating anything
      const latestOtpRes = await pool.query(
        'SELECT created_at FROM email_change_otps WHERE admin_id = $1 ORDER BY created_at DESC LIMIT 1',
        [admin.id]
      );
      if (latestOtpRes.rows.length > 0) {
        const elapsedMs = Date.now() - new Date(latestOtpRes.rows[0].created_at).getTime();
        if (elapsedMs < 60 * 1000) {
          const retryAfterSeconds = Math.ceil((60 * 1000 - elapsedMs) / 1000);
          res.status(429).json({
            error: `يرجى الانتظار ${retryAfterSeconds} ثانية قبل إعادة إرسال الرمز.`,
            code: 'COOLDOWN_ACTIVE',
            retryAfterSeconds,
          });
          return;
        }
      }

      // Check if email is already used by another admin (generic error message to avoid enumeration)
      const duplicateRes = await pool.query(
        'SELECT id FROM admins WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1',
        [cleanNewEmail, admin.id]
      );
      if (duplicateRes.rows.length > 0) {
        res.status(400).json({
          error: 'تعذر استخدام هذا البريد الإلكتروني. يرجى إدخال بريد إلكتروني صالح ومختلف.',
          code: 'EMAIL_UNAVAILABLE',
        });
        return;
      }

      // Generate cryptographically secure 6-digit OTP and hash it (bound to admin.id + cleanNewEmail)
      const rawOtp = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
      const salt = await bcrypt.genSalt(10);
      const otpHash = await bcrypt.hash(`${admin.id}:${cleanNewEmail}:${rawOtp}`, salt);
      const otpId = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        // Invalidate all previous unused OTPs for this admin
        await client.query(
          'UPDATE email_change_otps SET used = true WHERE admin_id = $1 AND used = false',
          [admin.id]
        );
        await client.query(
          `INSERT INTO email_change_otps (id, admin_id, new_email, otp_hash, attempts, max_attempts, used, expires_at, created_at)
           VALUES ($1, $2, $3, $4, 0, 5, false, $5, NOW())`,
          [otpId, admin.id, cleanNewEmail, otpHash, expiresAt]
        );
        await client.query('COMMIT');
      } catch (dbErr) {
        await client.query('ROLLBACK');
        throw dbErr;
      } finally {
        client.release();
      }

      const sendResult = await sendEmailChangeOtpEmail(cleanNewEmail, rawOtp);
      if (!sendResult.success) {
        // Mark newly created OTP as used so it cannot be verified if delivery failed
        await pool.query('UPDATE email_change_otps SET used = true WHERE id = $1', [otpId]);
        const isResendSandboxRestriction =
          sendResult.statusCode === 403 ||
          /only send testing emails to your own email address|verify a domain/i.test(sendResult.error || '');

        res.status(502).json({
          error: isResendSandboxRestriction
            ? 'تعذر الإرسال عبر Resend لأن النطاق غير موثق بعد (EMAIL_FROM يستخدم onboarding@resend.dev الذي يسمح فقط بالإرسال إلى بريد مالك حساب Resend). يرجى توثيق نطاقك في Resend وضبط المتغير EMAIL_FROM.'
            : `تعذر إرسال رمز التحقق عبر Resend: ${sendResult.error || 'خطأ في الإرسال'}`,
          code: isResendSandboxRestriction ? 'RESEND_DOMAIN_REQUIRED' : 'EMAIL_SEND_FAILED',
        });
        return;
      }

      res.json({
        success: true,
        newEmail: cleanNewEmail,
        expiresInSeconds: 600,
        cooldownSeconds: 60,
        message: 'تم إرسال رمز التحقق المكوّن من 6 أرقام إلى بريدك الإلكتروني الجديد.',
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة طلب تغيير البريد الإلكتروني.',
      });
    }
  });

  // Step 2 of Email Change: Verify 6-digit OTP and atomically update admin email in Neon
  app.post('/api/admin/email-change/verify', requireAdmin, async (req: AdminRequest, res) => {
    const { newEmail, otp } = req.body || {};
    const cleanNewEmail = String(newEmail || '')
      .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\s]/g, '')
      .toLowerCase();
    const cleanOtp = String(otp || '').replace(/\s+/g, '');

    if (!isValidEmailAddress(cleanNewEmail)) {
      res.status(400).json({ error: 'البريد الإلكتروني غير صالح.', code: 'INVALID_EMAIL' });
      return;
    }

    if (!/^\d{6}$/.test(cleanOtp)) {
      res.status(400).json({
        error: 'يرجى إدخال رمز تحقق صحيح مكوّن من 6 أرقام.',
        code: 'INVALID_OTP_FORMAT',
      });
      return;
    }

    const adminId = req.adminUserId!;
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const otpRes = await client.query(
        `SELECT id, admin_id, new_email, otp_hash, attempts, max_attempts, used, expires_at
         FROM email_change_otps
         WHERE admin_id = $1 AND new_email = $2 AND used = false
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [adminId, cleanNewEmail]
      );

      if (otpRes.rows.length === 0) {
        await client.query('ROLLBACK');
        res.status(400).json({
          error: 'لا يوجد رمز تحقق صالح لهذا البريد. يرجى طلب رمز جديد.',
          code: 'OTP_NOT_FOUND',
        });
        return;
      }

      const otpRow = otpRes.rows[0];

      if (new Date(otpRow.expires_at).getTime() < Date.now()) {
        await client.query('UPDATE email_change_otps SET used = true WHERE id = $1', [otpRow.id]);
        await client.query('COMMIT');
        res.status(400).json({
          error: 'انتهت صلاحية رمز التحقق (صالح لمدة 10 دقائق فقط). يرجى طلب رمز جديد.',
          code: 'OTP_EXPIRED',
        });
        return;
      }

      if (otpRow.attempts >= otpRow.max_attempts) {
        await client.query('UPDATE email_change_otps SET used = true WHERE id = $1', [otpRow.id]);
        await client.query('COMMIT');
        res.status(400).json({
          error: 'تم استنفاد الحد الأقصى لمحاولات التحقق الخاطئة (5 محاولات). يرجى طلب رمز جديد.',
          code: 'OTP_MAX_ATTEMPTS',
          remainingAttempts: 0,
        });
        return;
      }

      const isOtpMatch = await bcrypt.compare(
        `${adminId}:${cleanNewEmail}:${cleanOtp}`,
        otpRow.otp_hash
      );

      if (!isOtpMatch) {
        const nextAttempts = Number(otpRow.attempts) + 1;
        const maxAttempts = Number(otpRow.max_attempts) || 5;
        const exhausted = nextAttempts >= maxAttempts;
        await client.query(
          'UPDATE email_change_otps SET attempts = $1, used = $2 WHERE id = $3',
          [nextAttempts, exhausted, otpRow.id]
        );
        await client.query('COMMIT');

        res.status(400).json({
          error: exhausted
            ? 'رمز التحقق غير صحيح. تم استنفاد جميع المحاولات (5)، يرجى طلب رمز جديد.'
            : `رمز التحقق غير صحيح. تبقى لديك ${maxAttempts - nextAttempts} محاولة.`,
          code: exhausted ? 'OTP_MAX_ATTEMPTS' : 'INVALID_OTP',
          remainingAttempts: Math.max(0, maxAttempts - nextAttempts),
        });
        return;
      }

      // Final uniqueness safety check before updating admins
      const dupCheck = await client.query(
        'SELECT id FROM admins WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1',
        [cleanNewEmail, adminId]
      );
      if (dupCheck.rows.length > 0) {
        await client.query('UPDATE email_change_otps SET used = true WHERE id = $1', [otpRow.id]);
        await client.query('COMMIT');
        res.status(400).json({
          error: 'تعذر استخدام هذا البريد الإلكتروني. يرجى اختيار بريد إلكتروني آخر.',
          code: 'EMAIL_UNAVAILABLE',
        });
        return;
      }

      await client.query(
        'UPDATE admins SET email = $1, updated_at = NOW() WHERE id = $2',
        [cleanNewEmail, adminId]
      );

      await client.query(
        'UPDATE email_change_otps SET used = true WHERE admin_id = $1 AND used = false',
        [adminId]
      );

      await client.query('COMMIT');

      // Update active session email so current admin stays seamlessly authenticated
      for (const [, session] of adminTokens.entries()) {
        if (session.adminId === adminId) {
          session.email = cleanNewEmail;
        }
      }

      res.json({
        success: true,
        email: cleanNewEmail,
        message: 'تم التحقق من البريد الإلكتروني الجديد وتحديث الحساب بنجاح.',
      });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(500).json({
        error: err instanceof Error ? err.message : 'فشل تأكيد رمز التحقق وتحديث البريد الإلكتروني.',
      });
    } finally {
      client.release();
    }
  });

  // Admin Forgot Password Endpoint (Rate-Limited, Single-Use Token, Resend Email, Prevents Enumeration)
  app.post('/api/admin/forgot-password', async (req, res) => {
    const { email } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    // Rate limiting: max 3 attempts per 15 minutes per IP or email
    if (isResetRateLimited(`ip:${clientIp}`) || (cleanEmail && isResetRateLimited(`email:${cleanEmail}`))) {
      res.status(429).json({
        error: 'طلبات كثيرة جداً. يرجى الانتظار 15 دقيقة قبل المحاولة مجدداً.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    // Generic success response to prevent User Enumeration
    const genericResponse = {
      success: true,
      message: 'إذا كان البريد مسجلاً في النظام، فقد تم إرسال رابط استعادة كلمة المرور.',
    };

    if (!cleanEmail) {
      res.json(genericResponse);
      return;
    }

    try {
      const adminRes = await pool.query(
        'SELECT id, email FROM admins WHERE email = $1 LIMIT 1',
        [cleanEmail]
      );

      if (adminRes.rows.length === 0) {
        // Return generic success to prevent enumeration
        res.json(genericResponse);
        return;
      }

      const admin = adminRes.rows[0];

      // Generate cryptographically secure random token (32 bytes = 64 hex chars)
      const rawToken = crypto.randomBytes(32).toString('hex');
      // Store ONLY the SHA-256 hash in database
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15-minute TTL

      await pool.query(
        `INSERT INTO password_reset_tokens (id, admin_id, token_hash, expires_at, used, created_at)
         VALUES ($1, $2, $3, $4, false, NOW())`,
        [crypto.randomUUID(), admin.id, tokenHash, expiresAt]
      );

      // Target reset URL (supports custom APP_URL or defaults to production domain)
      const baseUrl = process.env.APP_URL || 'https://d-co-house.pages.dev';
      const resetUrl = `${baseUrl.replace(/\/$/, '')}/reset-password?token=${rawToken}`;

      await sendPasswordResetEmail(admin.email, resetUrl);

      res.json(genericResponse);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'فشل طلب استعادة كلمة المرور',
      });
    }
  });

  // Verify Reset Token Endpoint
  app.post('/api/admin/verify-reset-token', async (req, res) => {
    const { token } = req.body || {};
    const rawToken = String(token || '').trim();

    if (!rawToken) {
      res.status(400).json({ valid: false, error: 'رمز الاستعادة مطلوب' });
      return;
    }

    try {
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const tokenRes = await pool.query(
        'SELECT id, admin_id, expires_at, used FROM password_reset_tokens WHERE token_hash = $1',
        [tokenHash]
      );

      if (tokenRes.rows.length === 0) {
        res.status(404).json({ valid: false, error: 'رمز الاستعادة غير صالح أو غير موجود' });
        return;
      }

      const tokenRow = tokenRes.rows[0];
      if (tokenRow.used) {
        res.status(400).json({ valid: false, error: 'تم استخدام هذا الرمز مسبقاً' });
        return;
      }

      if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
        res.status(400).json({ valid: false, error: 'انتهت صلاحية رمز الاستعادة (صالح لمدة 15 دقيقة)' });
        return;
      }

      res.json({ valid: true });
    } catch (err) {
      res.status(500).json({ valid: false, error: err instanceof Error ? err.message : 'فشل التحقق من الرمز' });
    }
  });

  // Admin Reset Password Endpoint (Token Verification + Bcrypt Hash + Invalidate Sessions)
  app.post('/api/admin/reset-password', async (req, res) => {
    const { token, newPassword } = req.body || {};
    const rawToken = String(token || '').trim();
    const cleanNewPassword = String(newPassword || '');

    if (!rawToken || !cleanNewPassword) {
      res.status(400).json({ error: 'رمز الاستعادة وكلمة المرور الجديدة مطلوبان' });
      return;
    }

    if (cleanNewPassword.length < 8 || !/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(cleanNewPassword)) {
      res.status(400).json({
        error: 'كلمة المرور يجب أن تتكون من 8 أحرف على الأقل، وتحتوي على حرف كبير وحرف صغير ورقم.',
        code: 'WEAK_PASSWORD',
      });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const tokenRes = await client.query(
        'SELECT id, admin_id, expires_at, used FROM password_reset_tokens WHERE token_hash = $1 FOR UPDATE',
        [tokenHash]
      );

      if (tokenRes.rows.length === 0) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'رمز الاستعادة غير صالح أو غير موجود' });
        return;
      }

      const tokenRow = tokenRes.rows[0];
      if (tokenRow.used) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'تم استخدام هذا الرمز مسبقاً' });
        return;
      }

      if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'انتهت صلاحية رمز الاستعادة (صالح لمدة 15 دقيقة فقط)' });
        return;
      }

      const salt = await bcrypt.genSalt(10);
      const newHash = await bcrypt.hash(cleanNewPassword, salt);

      // Update password in Neon admins table
      await client.query(
        'UPDATE admins SET password_hash = $1, updated_at = NOW() WHERE id = $2',
        [newHash, tokenRow.admin_id]
      );

      // Mark token as used immediately
      await client.query(
        'UPDATE password_reset_tokens SET used = true WHERE id = $1',
        [tokenRow.id]
      );

      await client.query('COMMIT');

      // Revoke all existing sessions for this admin (force re-login)
      for (const [sToken, session] of adminTokens.entries()) {
        if (session.adminId === tokenRow.admin_id) {
          adminTokens.delete(sToken);
        }
      }

      res.json({
        success: true,
        message: 'تم إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.',
      });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'فشل إعادة تعيين كلمة المرور' });
    } finally {
      client.release();
    }
  });

  // Admin Change Password Endpoint (Authenticated)
  app.post('/api/admin/change-password', requireAdmin, async (req: AdminRequest, res) => {
    const { currentPassword, newPassword } = req.body || {};
    const cleanCurrent = String(currentPassword || '');
    const cleanNew = String(newPassword || '');

    if (!cleanCurrent || !cleanNew) {
      res.status(400).json({ error: 'Current and new passwords are required' });
      return;
    }

    if (cleanNew.length < 8 || !/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(cleanNew)) {
      res.status(400).json({ error: 'Password does not meet strength requirements' });
      return;
    }

    try {
      const adminRes = await pool.query('SELECT * FROM admins WHERE id = $1', [req.adminUserId]);
      if (adminRes.rows.length === 0) {
        res.status(404).json({ error: 'Admin not found' });
        return;
      }
      const admin = adminRes.rows[0];
      const match = await bcrypt.compare(cleanCurrent, admin.password_hash);
      if (!match) {
        res.status(401).json({ error: 'Incorrect current password', code: 'WRONG_CURRENT_PASSWORD' });
        return;
      }

      const salt = await bcrypt.genSalt(10);
      const newHash = await bcrypt.hash(cleanNew, salt);

      await pool.query('UPDATE admins SET password_hash = $1, updated_at = NOW() WHERE id = $2', [newHash, admin.id]);
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to change password' });
    }
  });

  // Public bootstrap data from Neon PostgreSQL
  app.get('/api/store/bootstrap', async (_req, res) => {
    try {
      const [catsRes, prodsRes, ratesRes, settingsRes] = await Promise.all([
        pool.query('SELECT * FROM categories WHERE is_active = true ORDER BY sort_order ASC'),
        pool.query('SELECT * FROM products WHERE is_published = true ORDER BY created_at DESC'),
        pool.query('SELECT * FROM delivery_rates WHERE is_active = true ORDER BY wilaya_code ASC'),
        pool.query('SELECT * FROM store_settings WHERE id = 1'),
      ]);

      res.json({
        source: 'neon',
        categories: catsRes.rows,
        products: prodsRes.rows,
        deliveryRates: ratesRes.rows,
        settings: settingsRes.rows[0] || null,
      });
    } catch (err) {
      res.status(502).json({
        source: 'error',
        error: err instanceof Error ? err.message : 'Failed to load store data from Neon PostgreSQL',
      });
    }
  });

  // Atomic Order Creation (Neon Transaction)
  app.post('/api/orders', async (req, res) => {
    const body = req.body || {};
    const firstName = String(body.firstName || '').trim();
    const lastName = String(body.lastName || '').trim();
    const phone = String(body.phone || '').trim();
    const wilayaCode = Number(body.wilayaCode);
    const commune = String(body.commune || '').trim();
    const deliveryMethod = String(body.deliveryMethod || '');
    const address = String(body.address || '').trim();
    const idempotencyKey = String(body.idempotencyKey || '').trim();
    const items = Array.isArray(body.items) ? body.items : [];

    if (!firstName || !lastName) {
      res.status(400).json({ error: 'First and last name are required', code: 'INVALID_NAME' });
      return;
    }
    if (!isValidAlgerianPhone(phone)) {
      res.status(400).json({ error: 'Valid Algerian phone number is required', code: 'INVALID_PHONE' });
      return;
    }
    if (!Number.isInteger(wilayaCode) || wilayaCode < 1 || wilayaCode > 58) {
      res.status(400).json({ error: 'Valid wilaya selection is required', code: 'INVALID_WILAYA' });
      return;
    }
    if (!commune) {
      res.status(400).json({ error: 'Commune is required', code: 'INVALID_COMMUNE' });
      return;
    }
    if (deliveryMethod !== 'home' && deliveryMethod !== 'office') {
      res.status(400).json({ error: 'Invalid delivery method', code: 'INVALID_DELIVERY_METHOD' });
      return;
    }
    if (deliveryMethod === 'home' && address.length < 3) {
      res.status(400).json({ error: 'Delivery address is required for home delivery', code: 'ADDRESS_REQUIRED' });
      return;
    }
    if (items.length === 0) {
      res.status(400).json({ error: 'Cart cannot be empty', code: 'EMPTY_CART' });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Check idempotency
      if (idempotencyKey) {
        const idempCheck = await client.query('SELECT * FROM orders WHERE idempotency_key = $1', [idempotencyKey]);
        if (idempCheck.rows.length > 0) {
          const ex = idempCheck.rows[0];
          await client.query('ROLLBACK');
          res.status(201).json({
            id: ex.id,
            order_number: ex.order_number,
            subtotal: ex.subtotal,
            delivery_fee: ex.delivery_fee,
            total_amount: ex.total_amount,
            wilaya_name: ex.wilaya_name,
            deduplicated: true,
          });
          return;
        }
      }

      // Get delivery rate
      const rateRes = await client.query('SELECT * FROM delivery_rates WHERE wilaya_code = $1 AND is_active = true', [wilayaCode]);
      if (rateRes.rows.length === 0) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Delivery unavailable for this wilaya', code: 'DELIVERY_UNAVAILABLE' });
        return;
      }
      const rate = rateRes.rows[0];
      const deliveryFee = deliveryMethod === 'home' ? rate.home_price : rate.office_price;
      if (deliveryFee === null || deliveryFee === undefined) {
        await client.query('ROLLBACK');
        res.status(400).json({ error: 'Delivery method unavailable', code: 'DELIVERY_METHOD_UNAVAILABLE' });
        return;
      }

      let subtotal = 0;
      const aggregatedItems = new Map<string, number>();
      for (const item of items) {
        const pId = String(item.productId || '');
        const qty = Number(item.quantity || 0);
        if (!pId || qty <= 0) {
          await client.query('ROLLBACK');
          res.status(400).json({ error: 'Invalid cart item quantity', code: 'INVALID_QUANTITY' });
          return;
        }
        aggregatedItems.set(pId, (aggregatedItems.get(pId) || 0) + qty);
      }

      const productDetails = new Map<string, any>();
      for (const [pId, qty] of aggregatedItems.entries()) {
        const prodRes = await client.query('SELECT * FROM products WHERE id = $1 AND is_published = true FOR UPDATE', [pId]);
        if (prodRes.rows.length === 0) {
          await client.query('ROLLBACK');
          res.status(400).json({ error: 'Product not found', code: 'PRODUCT_NOT_FOUND' });
          return;
        }
        const prod = prodRes.rows[0];
        if (prod.stock_quantity < qty) {
          await client.query('ROLLBACK');
          res.status(409).json({ error: `Insufficient stock for ${prod.name_ar}`, code: 'INSUFFICIENT_STOCK' });
          return;
        }
        subtotal += Number(prod.price) * qty;
        productDetails.set(pId, prod);
      }

      const totalAmount = subtotal + Number(deliveryFee);
      const orderNumber = 'DH-' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
      const wilayaNameStr = `${rate.wilaya_name_fr} - ${rate.wilaya_name_ar}`;

      const orderInsertRes = await client.query(
        `INSERT INTO orders (
          order_number, idempotency_key, customer_first_name, customer_last_name, customer_phone,
          wilaya_code, wilaya_name, commune, delivery_method, address, subtotal, delivery_fee, total_amount, status, payment_method
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'New', 'COD') RETURNING *`,
        [orderNumber, idempotencyKey || null, firstName, lastName, normalizePhone(phone), wilayaCode, wilayaNameStr, commune, deliveryMethod, address || null, subtotal, deliveryFee, totalAmount]
      );

      const createdOrder = orderInsertRes.rows[0];
      const orderItemsList = [];

      for (const [pId, qty] of aggregatedItems.entries()) {
        const prod = productDetails.get(pId);
        const lineTotal = Number(prod.price) * qty;

        await client.query(
          `INSERT INTO order_items (order_id, product_id, product_name_ar, product_name_fr, unit_price, quantity, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [createdOrder.id, prod.id, prod.name_ar, prod.name_fr, prod.price, qty, lineTotal]
        );

        await client.query(
          `UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2`,
          [qty, prod.id]
        );

        orderItemsList.push({ product_name_ar: prod.name_ar, quantity: qty, unit_price: Number(prod.price) });
      }

      await client.query('COMMIT');

      // Send WhatsApp notification in background
      const settingsRes = await pool.query('SELECT whatsapp_number FROM store_settings WHERE id = 1');
      const recipient = process.env.WHATSAPP_RECIPIENT_PHONE || settingsRes.rows[0]?.whatsapp_number || '+213660131093';
      const waResult = await sendWhatsAppOrderNotification({
        order_number: orderNumber,
        customer_first_name: firstName,
        customer_last_name: lastName,
        customer_phone: normalizePhone(phone),
        wilaya_name: wilayaNameStr,
        commune,
        delivery_method: deliveryMethod,
        address: address || null,
        delivery_fee: Number(deliveryFee),
        total_amount: Number(totalAmount),
        items: orderItemsList,
      }, recipient);

      await pool.query(
        `UPDATE orders SET whatsapp_status = $1, whatsapp_error = $2 WHERE id = $3`,
        [waResult.status, waResult.error_message, createdOrder.id]
      );

      await pool.query(
        `INSERT INTO notification_logs (order_id, order_number, channel, recipient, status, error_message, provider_response)
         VALUES ($1, $2, 'whatsapp', $3, $4, $5, $6)`,
        [createdOrder.id, orderNumber, recipient, waResult.status, waResult.error_message, waResult.provider_response ? JSON.stringify(waResult.provider_response) : null]
      );

      res.status(201).json({
        id: createdOrder.id,
        order_number: orderNumber,
        subtotal,
        delivery_fee: Number(deliveryFee),
        total_amount: Number(totalAmount),
        wilaya_name: wilayaNameStr,
        deduplicated: false,
      });
    } catch (err) {
      await client.query('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Order creation failed' });
    } finally {
      client.release();
    }
  });

  // Admin Overview API
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    try {
      const [cats, prods, rates, orders, settings, logs] = await Promise.all([
        pool.query('SELECT * FROM categories ORDER BY sort_order ASC'),
        pool.query('SELECT * FROM products ORDER BY created_at DESC'),
        pool.query('SELECT * FROM delivery_rates ORDER BY wilaya_code ASC'),
        pool.query('SELECT * FROM orders ORDER BY created_at DESC'),
        pool.query('SELECT * FROM store_settings WHERE id = 1'),
        pool.query('SELECT * FROM notification_logs ORDER BY created_at DESC LIMIT 50'),
      ]);

      // fetch items for each order
      const ordersWithItems = await Promise.all(
        orders.rows.map(async (o) => {
          const itemsRes = await pool.query('SELECT * FROM order_items WHERE order_id = $1', [o.id]);
          return { ...o, items: itemsRes.rows };
        })
      );

      res.json({
        categories: cats.rows,
        products: prods.rows,
        deliveryRates: rates.rows,
        orders: ordersWithItems,
        settings: settings.rows[0] || null,
        notificationLogs: logs.rows,
        whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load admin overview' });
    }
  });

  // Admin: Image Upload (saves to public/assets/uploads)
  app.post('/api/admin/upload-image', requireAdmin, async (req, res) => {
    const fileName = String(req.body?.fileName || 'image.jpg');
    const dataUrl = String(req.body?.dataUrl || '');
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Only JPEG, PNG, or WEBP base64 images are supported' });
      return;
    }
    const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length > 3 * 1024 * 1024) {
      res.status(413).json({ error: 'Image size must be under 3MB' });
      return;
    }

    const uploadsDir = path.resolve(process.cwd(), 'public', 'assets', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const safeObjectName = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const filePath = path.join(uploadsDir, safeObjectName);
    fs.writeFileSync(filePath, buffer);

    const publicUrl = `/assets/uploads/${safeObjectName}`;
    res.json({ url: publicUrl, originalName: fileName });
  });

  // Admin: Products CRUD
  app.post('/api/admin/products', requireAdmin, async (req, res) => {
    const b = req.body || {};
    const id = crypto.randomUUID();
    const categoryId = String(b.category_id || '') || null;
    const slug = String(b.slug || `product-${Date.now()}`).toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const nameAr = String(b.name_ar || '').trim();
    const nameFr = String(b.name_fr || '').trim();
    const descAr = String(b.description_ar || '').trim();
    const descFr = String(b.description_fr || '').trim();
    const price = Number(b.price);
    const isDemoPrice = Boolean(b.is_demo_price);
    const stockQuantity = Math.max(0, Math.floor(Number(b.stock_quantity || 0)));
    const imageUrl = String(b.image_url || '').trim();
    const isPublished = b.is_published !== false;
    const isFeatured = Boolean(b.is_featured);

    if (!nameAr || !nameFr || !Number.isFinite(price) || price < 0 || !isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid or missing required product fields' });
      return;
    }

    try {
      const dbRes = await pool.query(
        `INSERT INTO products (id, category_id, slug, name_ar, name_fr, description_ar, description_fr, price, is_demo_price, stock_quantity, image_url, is_published, is_featured)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
        [id, categoryId, slug, nameAr, nameFr, descAr, descFr, price, isDemoPrice, stockQuantity, imageUrl, isPublished, isFeatured]
      );
      res.status(201).json(dbRes.rows[0]);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create product' });
    }
  });

  app.put('/api/admin/products/:id', requireAdmin, async (req, res) => {
    const id = req.params.id;
    const b = req.body || {};
    const price = Number(b.price);
    const stock = Number(b.stock_quantity);
    const imageUrl = String(b.image_url || '').trim();
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(stock) || stock < 0 || !isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid product price, stock, or image_url' });
      return;
    }

    try {
      const dbRes = await pool.query(
        `UPDATE products SET category_id = $1, slug = $2, name_ar = $3, name_fr = $4, description_ar = $5, description_fr = $6,
         price = $7, is_demo_price = $8, stock_quantity = $9, image_url = $10, is_published = $11, is_featured = $12, updated_at = NOW()
         WHERE id = $13 RETURNING *`,
        [b.category_id || null, b.slug, b.name_ar, b.name_fr, b.description_ar, b.description_fr, price, Boolean(b.is_demo_price), Math.floor(stock), imageUrl, Boolean(b.is_published), Boolean(b.is_featured), id]
      );
      if (dbRes.rows.length === 0) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      res.json(dbRes.rows[0]);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update product' });
    }
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
    try {
      await pool.query('DELETE FROM products WHERE id = $1', [req.params.id]);
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete product' });
    }
  });

  // Admin: Categories CRUD
  app.post('/api/admin/categories', requireAdmin, async (req, res) => {
    const b = req.body || {};
    const id = crypto.randomUUID();
    const slug = String(b.slug || `cat-${Date.now()}`).toLowerCase().replace(/[^a-z0-9-]/g, '-');
    const nameAr = String(b.name_ar || '').trim();
    const nameFr = String(b.name_fr || '').trim();
    const descAr = String(b.description_ar || '').trim();
    const descFr = String(b.description_fr || '').trim();
    const imageUrl = String(b.image_url || '').trim();
    const sortOrder = Number(b.sort_order || 10);
    const isActive = b.is_active !== false;

    if (!nameAr || !nameFr || (imageUrl && !isSafeImageUrl(imageUrl))) {
      res.status(400).json({ error: 'Valid category names are required' });
      return;
    }

    try {
      const dbRes = await pool.query(
        `INSERT INTO categories (id, slug, name_ar, name_fr, description_ar, description_fr, image_url, sort_order, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
        [id, slug, nameAr, nameFr, descAr, descFr, imageUrl, sortOrder, isActive]
      );
      res.status(201).json(dbRes.rows[0]);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create category' });
    }
  });

  app.put('/api/admin/categories/:id', requireAdmin, async (req, res) => {
    const b = req.body || {};
    try {
      const dbRes = await pool.query(
        `UPDATE categories SET slug = $1, name_ar = $2, name_fr = $3, description_ar = $4, description_fr = $5,
         image_url = $6, sort_order = $7, is_active = $8 WHERE id = $9 RETURNING *`,
        [b.slug, b.name_ar, b.name_fr, b.description_ar, b.description_fr, b.image_url || '', Number(b.sort_order || 0), Boolean(b.is_active), req.params.id]
      );
      if (dbRes.rows.length === 0) {
        res.status(404).json({ error: 'Category not found' });
        return;
      }
      res.json(dbRes.rows[0]);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update category' });
    }
  });

  app.delete('/api/admin/categories/:id', requireAdmin, async (req, res) => {
    try {
      await pool.query('DELETE FROM categories WHERE id = $1', [req.params.id]);
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete category' });
    }
  });

  // Admin: Order Status Update
  app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
    const status = String(req.body?.status || '');
    const allowed = ['New', 'Confirmed', 'Preparing', 'Shipped', 'Delivered', 'Cancelled'];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid order status' });
      return;
    }

    try {
      const dbRes = await pool.query(
        `UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [status, req.params.id]
      );
      if (dbRes.rows.length === 0) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }
      res.json(dbRes.rows[0]);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update order status' });
    }
  });

  // Admin: Single Order Delete
  app.delete('/api/admin/orders/:id', requireAdmin, async (req, res) => {
    const orderId = String(req.params.id || '').trim();
    try {
      const dbRes = await pool.query('DELETE FROM orders WHERE id = $1 RETURNING id, order_number', [orderId]);
      if (dbRes.rows.length === 0) {
        res.status(404).json({ error: 'Order not found' });
        return;
      }
      res.json({ deleted: true, deletedIds: dbRes.rows.map(r => r.id), deletedCount: dbRes.rows.length });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to delete order' });
    }
  });

  // Admin: Bulk Order Delete
  app.post('/api/admin/orders/bulk-delete', requireAdmin, async (req, res) => {
    const orderIds = Array.isArray(req.body?.orderIds) ? req.body.orderIds.map((id: any) => String(id || '').trim()) : [];
    if (orderIds.length === 0) {
      res.status(400).json({ error: 'orderIds array required' });
      return;
    }

    try {
      const placeholders = orderIds.map((_: string, i: number) => `$${i + 1}`).join(', ');
      const dbRes = await pool.query(`DELETE FROM orders WHERE id IN (${placeholders}) RETURNING id, order_number`, orderIds);
      if (dbRes.rows.length === 0) {
        res.status(404).json({ error: 'No matching orders found' });
        return;
      }
      res.json({ deleted: true, deletedIds: dbRes.rows.map(r => r.id), deletedCount: dbRes.rows.length });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Bulk delete failed' });
    }
  });

  // Admin: Delivery Rate Update
  app.put('/api/admin/delivery-rates/:wilayaCode', requireAdmin, async (req, res) => {
    const wilayaCode = Number(req.params.wilayaCode);
    const b = req.body || {};
    const homePrice = b.home_price === null || b.home_price === '' ? null : Number(b.home_price);
    const officePrice = b.office_price === null || b.office_price === '' ? null : Number(b.office_price);
    const isActive = Boolean(b.is_active);
    const needsReview = Boolean(b.needs_review);
    const reviewNote = b.review_note || null;

    try {
      const dbRes = await pool.query(
        `UPDATE delivery_rates SET home_price = $1, office_price = $2, is_active = $3, needs_review = $4, review_note = $5, updated_at = NOW()
         WHERE wilaya_code = $6 RETURNING *`,
        [homePrice, officePrice, isActive, needsReview, reviewNote, wilayaCode]
      );
      if (dbRes.rows.length === 0) {
        res.status(404).json({ error: 'Wilaya not found' });
        return;
      }
      res.json(dbRes.rows[0]);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update delivery rate' });
    }
  });

  // Admin: Store Settings Update
  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
    const b = req.body || {};
    try {
      const dbRes = await pool.query(
        `UPDATE store_settings SET store_name = $1, phone = $2, whatsapp_number = $3, instagram_url = $4, facebook_url = $5, tiktok_url = $6, support_email = $7, updated_at = NOW()
         WHERE id = 1 RETURNING *`,
        [String(b.store_name || 'Deco House'), String(b.phone || ''), String(b.whatsapp_number || ''), String(b.instagram_url || ''), String(b.facebook_url || ''), String(b.tiktok_url || ''), String(b.support_email || '')]
      );
      res.json(dbRes.rows[0]);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update store settings' });
    }
  });

  // Admin: WhatsApp Test
  app.post('/api/admin/whatsapp-test', requireAdmin, async (_req, res) => {
    try {
      const settingsRes = await pool.query('SELECT whatsapp_number FROM store_settings WHERE id = 1');
      const recipient = process.env.WHATSAPP_RECIPIENT_PHONE || settingsRes.rows[0]?.whatsapp_number || '+213660131093';
      const result = await sendWhatsAppOrderNotification({
        order_number: 'TEST-WHATSAPP',
        customer_first_name: 'اختبار',
        customer_last_name: 'Deco House',
        customer_phone: '0660131093',
        wilaya_name: 'Alger - الجزائر',
        commune: 'الجزائر الوسطى',
        delivery_method: 'home',
        address: 'اختبار اتصال WhatsApp Business Cloud API',
        delivery_fee: 500,
        total_amount: 3700,
        items: [{ product_name_ar: 'صينية ديكور ذهبية (اختبار)', quantity: 1, unit_price: 3200 }],
      }, recipient);

      await pool.query(
        `INSERT INTO notification_logs (order_id, order_number, channel, recipient, status, error_message, provider_response)
         VALUES (NULL, 'TEST-WHATSAPP', 'whatsapp', $1, $2, $3, $4)`,
        [recipient, result.status, result.error_message, result.provider_response ? JSON.stringify(result.provider_response) : null]
      );

      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'WhatsApp test failed' });
    }
  });

  // Vite vs Static
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(404).send('Build not found');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Deco House Neon PostgreSQL server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
