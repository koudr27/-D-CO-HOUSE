import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Category,
  DeliveryMethod,
  OrderStatus,
  Product,
} from './src/types/store';

const PORT = 3000;
const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://kgtkzaiygqcjoupvdvdx.supabase.co'
)
  .trim()
  .replace(/\/+$/, '');

const SUPABASE_PUBLIC_KEY = (
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ''
).trim();

const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

interface AdminRequest extends Request {
  supabaseClient?: SupabaseClient;
  adminUserId?: string;
  adminEmail?: string;
}

function getSupabaseAdminClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSupabasePublicClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_PUBLIC_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSupabaseUserClient(token: string): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_PUBLIC_KEY || !token) return null;
  return createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });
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

async function requireAdmin(req: AdminRequest, res: Response, next: NextFunction): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_PUBLIC_KEY) {
    res.status(503).json({
      error: 'Supabase public key (VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY) is not configured on the server.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const publicClient = getSupabasePublicClient();
  const userClient = getSupabaseUserClient(token);
  const adminClient = getSupabaseAdminClient();
  if (!publicClient || !userClient) {
    res.status(503).json({ error: 'Supabase client unavailable' });
    return;
  }

  const { data, error } = await publicClient.auth.getUser(token);
  if (error || !data?.user) {
    res.status(401).json({ error: 'Invalid or expired Supabase session' });
    return;
  }

  const dbForProfileCheck = adminClient || userClient;
  const { data: profile, error: profileError } = await dbForProfileCheck
    .from('profiles')
    .select('id, email, role')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profileError) {
    res.status(500).json({ error: `Failed to verify admin profile: ${profileError.message}` });
    return;
  }

  if (!profile || profile.role !== 'admin') {
    res.status(403).json({ error: 'Admin privileges required in profiles table' });
    return;
  }

  req.supabaseClient = adminClient || userClient;
  req.adminUserId = data.user.id;
  req.adminEmail = profile.email || data.user.email || '';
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
    delivery_method: DeliveryMethod;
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
      error_message:
        'WhatsApp Cloud API credentials (WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID) are not configured on the server.',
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
      error_message: err instanceof Error ? err.message : 'Network error calling WhatsApp Cloud API',
    };
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Health & config status (exposes ZERO secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      supabaseUrl: SUPABASE_URL,
      supabaseConfigured: Boolean(SUPABASE_URL && SUPABASE_PUBLIC_KEY),
      supabaseKeyFormat: !SUPABASE_PUBLIC_KEY
        ? 'missing'
        : SUPABASE_PUBLIC_KEY.startsWith('sb_publishable_')
        ? 'publishable'
        : SUPABASE_PUBLIC_KEY.startsWith('eyJ')
        ? 'jwt_anon'
        : 'other',
      serviceRoleConfigured: Boolean(SUPABASE_SERVICE_ROLE_KEY),
      whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
    });
  });

  // Read-only allowlisted SQL download endpoint for the 3 setup files
  app.get('/downloads/:filename', (req, res) => {
    const sqlAllowlist: Record<string, string> = {
      '001_initial_schema.sql': path.resolve(process.cwd(), 'supabase', 'migrations', '001_initial_schema.sql'),
      '002_admin_profile_and_security_hardening.sql': path.resolve(
        process.cwd(),
        'supabase',
        'migrations',
        '002_admin_profile_and_security_hardening.sql'
      ),
      '003_fix_create_order_atomic.sql': path.resolve(
        process.cwd(),
        'supabase',
        'migrations',
        '003_fix_create_order_atomic.sql'
      ),
      '004_admin_delete_orders.sql': path.resolve(
        process.cwd(),
        'supabase',
        'migrations',
        '004_admin_delete_orders.sql'
      ),
      'seed.sql': path.resolve(process.cwd(), 'supabase', 'seed.sql'),
      'deco_house_setup.sql': path.resolve(process.cwd(), 'supabase', 'deco_house_setup.sql'),
    };
    const requested = req.params.filename;
    const targetPath = Object.prototype.hasOwnProperty.call(sqlAllowlist, requested)
      ? sqlAllowlist[requested]
      : null;

    if (!targetPath || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${requested}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(targetPath);
  });

  // Public bootstrap data from Supabase (never falls back silently on DB errors)
  app.get('/api/store/bootstrap', async (_req, res) => {
    const client = getSupabaseAdminClient() || getSupabasePublicClient();
    if (!client) {
      res.status(503).json({
        source: 'unconfigured',
        error: 'Supabase connection is not configured (missing VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY).',
      });
      return;
    }

    try {
      const [catsRes, prodsRes, ratesRes, settingsRes] = await Promise.all([
        client.from('categories').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
        client.from('products').select('*').eq('is_published', true).order('created_at', { ascending: false }),
        client.from('delivery_rates').select('*').eq('is_active', true).order('wilaya_code', { ascending: true }),
        client.from('store_settings').select('*').eq('id', 1).maybeSingle(),
      ]);

      if (catsRes.error || prodsRes.error || ratesRes.error) {
        res.status(502).json({
          source: 'error',
          error:
            catsRes.error?.message ||
            prodsRes.error?.message ||
            ratesRes.error?.message ||
            'Failed to load store data from Supabase',
        });
        return;
      }

      res.json({
        source: 'supabase',
        categories: catsRes.data || [],
        products: prodsRes.data || [],
        deliveryRates: ratesRes.data || [],
        settings: settingsRes.data || null,
      });
    } catch (err) {
      res.status(502).json({
        source: 'error',
        error: err instanceof Error ? err.message : 'Failed to connect to Supabase',
      });
    }
  });

  // Atomic Order Creation (strictly backed by Supabase create_order_atomic RPC)
  app.post('/api/orders', async (req, res) => {
    const body = req.body || {};
    const firstName = String(body.firstName || '').trim();
    const lastName = String(body.lastName || '').trim();
    const phone = String(body.phone || '').trim();
    const wilayaCode = Number(body.wilayaCode);
    const commune = String(body.commune || '').trim();
    const deliveryMethod = String(body.deliveryMethod || '') as DeliveryMethod;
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

    const adminClient = getSupabaseAdminClient();
    const publicClient = getSupabasePublicClient();
    const sbClient = adminClient || publicClient;

    if (!sbClient) {
      res.status(503).json({
        error: 'Supabase is not configured. Order cannot be persisted right now.',
        code: 'SUPABASE_NOT_CONFIGURED',
      });
      return;
    }

    try {
      const { data: rpcData, error: rpcError } = await sbClient.rpc('create_order_atomic', {
        p_idempotency_key: idempotencyKey || null,
        p_first_name: firstName,
        p_last_name: lastName,
        p_phone: normalizePhone(phone),
        p_wilaya_code: wilayaCode,
        p_commune: commune,
        p_delivery_method: deliveryMethod,
        p_address: deliveryMethod === 'home' ? address : null,
        p_items: items.map((i: { productId: string; quantity: number }) => ({
          productId: i.productId,
          quantity: Number(i.quantity),
        })),
      });

      if (rpcError) {
        const status = rpcError.message.includes('INSUFFICIENT_STOCK') ? 409 : 400;
        res.status(status).json({ error: rpcError.message, code: 'ORDER_FAILED' });
        return;
      }

      const created = rpcData as {
        id: string;
        order_number: string;
        subtotal: number;
        delivery_fee: number;
        total_amount: number;
        wilaya_name: string;
        deduplicated: boolean;
      };

      if (!created.deduplicated && adminClient) {
        const { data: orderItems } = await adminClient
          .from('order_items')
          .select('product_name_ar, quantity, unit_price')
          .eq('order_id', created.id);
        const { data: settingsRow } = await adminClient
          .from('store_settings')
          .select('whatsapp_number')
          .eq('id', 1)
          .maybeSingle();

        const recipient = process.env.WHATSAPP_RECIPIENT_PHONE || settingsRow?.whatsapp_number || '+213660131093';
        const waResult = await sendWhatsAppOrderNotification(
          {
            order_number: created.order_number,
            customer_first_name: firstName,
            customer_last_name: lastName,
            customer_phone: normalizePhone(phone),
            wilaya_name: created.wilaya_name,
            commune,
            delivery_method: deliveryMethod,
            address: deliveryMethod === 'home' ? address : null,
            delivery_fee: Number(created.delivery_fee),
            total_amount: Number(created.total_amount),
            items: orderItems || [],
          },
          recipient
        );

        await adminClient
          .from('orders')
          .update({
            whatsapp_status: waResult.status,
            whatsapp_error: waResult.error_message,
          })
          .eq('id', created.id);

        await adminClient.from('notification_logs').insert({
          order_id: created.id,
          order_number: created.order_number,
          channel: 'whatsapp',
          recipient,
          status: waResult.status,
          error_message: waResult.error_message,
          provider_response: waResult.provider_response || null,
        });
      }

      res.status(201).json(created);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Order creation failed' });
    }
  });

  // Admin Overview & Management APIs (all protected by requireAdmin + verified profiles.role === 'admin')
  app.get('/api/admin/overview', requireAdmin, async (req: AdminRequest, res) => {
    const db = req.supabaseClient!;
    const [cats, prods, rates, orders, settings, logs] = await Promise.all([
      db.from('categories').select('*').order('sort_order', { ascending: true }),
      db.from('products').select('*').order('created_at', { ascending: false }),
      db.from('delivery_rates').select('*').order('wilaya_code', { ascending: true }),
      db.from('orders').select('*, items:order_items(*)').order('created_at', { ascending: false }),
      db.from('store_settings').select('*').eq('id', 1).maybeSingle(),
      db.from('notification_logs').select('*').order('created_at', { ascending: false }).limit(50),
    ]);

    const firstError =
      cats.error || prods.error || rates.error || orders.error || settings.error || logs.error;
    if (firstError) {
      res.status(400).json({ error: firstError.message });
      return;
    }

    res.json({
      categories: cats.data || [],
      products: prods.data || [],
      deliveryRates: rates.data || [],
      orders: orders.data || [],
      settings: settings.data || null,
      notificationLogs: logs.data || [],
      whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
    });
  });

  // Admin: Image Upload -> Supabase Storage (product-images bucket)
  app.post('/api/admin/upload-image', requireAdmin, async (req: AdminRequest, res) => {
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

    const safeObjectName = `${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const db = req.supabaseClient!;
    const { error } = await db.storage
      .from('product-images')
      .upload(safeObjectName, buffer, { contentType: mime, upsert: false });
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    const { data: urlData } = db.storage.from('product-images').getPublicUrl(safeObjectName);
    res.json({ url: urlData.publicUrl, originalName: fileName });
  });

  // Admin: Products CRUD
  app.post('/api/admin/products', requireAdmin, async (req: AdminRequest, res) => {
    const b = req.body || {};
    const product: Product = {
      id: crypto.randomUUID(),
      category_id: String(b.category_id || ''),
      slug: String(b.slug || `product-${Date.now()}`).toLowerCase().replace(/[^a-z0-9-]/g, '-'),
      name_ar: String(b.name_ar || '').trim(),
      name_fr: String(b.name_fr || '').trim(),
      description_ar: String(b.description_ar || '').trim(),
      description_fr: String(b.description_fr || '').trim(),
      price: Number(b.price),
      is_demo_price: Boolean(b.is_demo_price),
      stock_quantity: Math.max(0, Math.floor(Number(b.stock_quantity || 0))),
      image_url: String(b.image_url || '').trim(),
      is_published: b.is_published !== false,
      is_featured: Boolean(b.is_featured),
    };

    if (
      !product.name_ar ||
      !product.name_fr ||
      !Number.isFinite(product.price) ||
      product.price < 0 ||
      !isSafeImageUrl(product.image_url)
    ) {
      res.status(400).json({ error: 'Invalid or missing required product fields' });
      return;
    }

    const { data, error } = await req.supabaseClient!.from('products').insert(product).select().single();
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.status(201).json(data);
  });

  app.put('/api/admin/products/:id', requireAdmin, async (req: AdminRequest, res) => {
    const id = req.params.id;
    const b = req.body || {};
    const price = Number(b.price);
    const stock = Number(b.stock_quantity);
    const imageUrl = String(b.image_url || '').trim();
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(stock) || stock < 0 || !isSafeImageUrl(imageUrl)) {
      res.status(400).json({ error: 'Invalid product price, stock, or image_url' });
      return;
    }
    const patch = {
      category_id: b.category_id,
      slug: b.slug,
      name_ar: b.name_ar,
      name_fr: b.name_fr,
      description_ar: b.description_ar,
      description_fr: b.description_fr,
      price,
      is_demo_price: Boolean(b.is_demo_price),
      stock_quantity: Math.max(0, Math.floor(stock)),
      image_url: imageUrl,
      is_published: Boolean(b.is_published),
      is_featured: Boolean(b.is_featured),
    };

    const { data, error } = await req.supabaseClient!
      .from('products')
      .update(patch)
      .eq('id', id)
      .select()
      .single();
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json(data);
  });

  app.delete('/api/admin/products/:id', requireAdmin, async (req: AdminRequest, res) => {
    const { error } = await req.supabaseClient!.from('products').delete().eq('id', req.params.id);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ deleted: true });
  });

  // Admin: Categories CRUD
  app.post('/api/admin/categories', requireAdmin, async (req: AdminRequest, res) => {
    const b = req.body || {};
    const category: Category = {
      id: crypto.randomUUID(),
      slug: String(b.slug || `cat-${Date.now()}`).toLowerCase().replace(/[^a-z0-9-]/g, '-'),
      name_ar: String(b.name_ar || '').trim(),
      name_fr: String(b.name_fr || '').trim(),
      description_ar: String(b.description_ar || '').trim(),
      description_fr: String(b.description_fr || '').trim(),
      image_url: String(b.image_url || '').trim(),
      sort_order: Number(b.sort_order || 10),
      is_active: b.is_active !== false,
    };
    if (!category.name_ar || !category.name_fr || (category.image_url && !isSafeImageUrl(category.image_url))) {
      res.status(400).json({ error: 'Valid Arabic/French category names and safe image URL are required' });
      return;
    }
    const { data, error } = await req.supabaseClient!.from('categories').insert(category).select().single();
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.status(201).json(data);
  });

  app.put('/api/admin/categories/:id', requireAdmin, async (req: AdminRequest, res) => {
    const b = req.body || {};
    const cleanImg = b.image_url !== undefined ? String(b.image_url || '').trim() : undefined;
    if (cleanImg && !isSafeImageUrl(cleanImg)) {
      res.status(400).json({ error: 'Invalid category image URL' });
      return;
    }
    const patch = {
      slug: b.slug,
      name_ar: b.name_ar,
      name_fr: b.name_fr,
      description_ar: b.description_ar,
      description_fr: b.description_fr,
      image_url: cleanImg,
      sort_order: b.sort_order,
      is_active: b.is_active,
    };
    const { data, error } = await req.supabaseClient!
      .from('categories')
      .update(patch)
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json(data);
  });

  app.delete('/api/admin/categories/:id', requireAdmin, async (req: AdminRequest, res) => {
    const { error } = await req.supabaseClient!.from('categories').delete().eq('id', req.params.id);
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json({ deleted: true });
  });

  // Admin: Order Status Update
  app.patch('/api/admin/orders/:id', requireAdmin, async (req: AdminRequest, res) => {
    const status = String(req.body?.status || '') as OrderStatus;
    const allowed: OrderStatus[] = ['New', 'Confirmed', 'Preparing', 'Shipped', 'Delivered', 'Cancelled'];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid order status' });
      return;
    }

    const { data, error } = await req.supabaseClient!
      .from('orders')
      .update({ status })
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json(data);
  });

  // Admin: Single Order Delete (cascade cleans order_items + notification_logs)
  app.delete('/api/admin/orders/:id', requireAdmin, async (req: AdminRequest, res) => {
    const orderId = String(req.params.id || '').trim();
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(orderId)) {
      res.status(400).json({ error: 'Invalid order ID' });
      return;
    }

    const db = req.supabaseClient!;
    const { data, error } = await db
      .from('orders')
      .delete()
      .eq('id', orderId)
      .select('id, order_number');

    if (error) {
      res.status(400).json({ error: error.message, code: error.code });
      return;
    }

    if (!data || data.length === 0) {
      res.status(404).json({ error: 'Order not found or delete not permitted' });
      return;
    }

    res.json({ deleted: true, deletedIds: data.map((r) => r.id), deletedCount: data.length });
  });

  // Admin: Bulk Order Delete
  app.post('/api/admin/orders/bulk-delete', requireAdmin, async (req: AdminRequest, res) => {
    const rawIds = Array.isArray(req.body?.orderIds) ? req.body.orderIds : [];
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const orderIds = Array.from(
      new Set(
        rawIds
          .map((id: unknown) => String(id || '').trim())
          .filter((id: string) => uuidRegex.test(id))
      )
    );

    if (orderIds.length === 0 || orderIds.length !== rawIds.length) {
      res.status(400).json({ error: 'Valid non-empty orderIds array is required' });
      return;
    }

    const db = req.supabaseClient!;
    const { data, error } = await db
      .from('orders')
      .delete()
      .in('id', orderIds)
      .select('id, order_number');

    if (error) {
      res.status(400).json({ error: error.message, code: error.code });
      return;
    }

    if (!data || data.length === 0) {
      res.status(404).json({ error: 'No matching orders found or delete not permitted' });
      return;
    }

    res.json({
      deleted: true,
      deletedIds: data.map((r) => r.id),
      deletedCount: data.length,
    });
  });

  // Admin: Delivery Rate Update
  app.put('/api/admin/delivery-rates/:wilayaCode', requireAdmin, async (req: AdminRequest, res) => {
    const wilayaCode = Number(req.params.wilayaCode);
    if (!Number.isInteger(wilayaCode) || wilayaCode < 1 || wilayaCode > 58) {
      res.status(400).json({ error: 'Invalid wilaya code' });
      return;
    }
    const b = req.body || {};
    const homePrice = b.home_price === null || b.home_price === '' ? null : Number(b.home_price);
    const officePrice = b.office_price === null || b.office_price === '' ? null : Number(b.office_price);
    if (
      (homePrice !== null && (!Number.isFinite(homePrice) || homePrice < 0)) ||
      (officePrice !== null && (!Number.isFinite(officePrice) || officePrice < 0))
    ) {
      res.status(400).json({ error: 'Invalid delivery price' });
      return;
    }
    const isActive = Boolean(b.is_active);
    const needsReview = Boolean(b.needs_review);
    const reviewNote = b.review_note === undefined ? null : b.review_note;

    const { data, error } = await req.supabaseClient!
      .from('delivery_rates')
      .update({
        home_price: homePrice,
        office_price: officePrice,
        is_active: isActive,
        needs_review: needsReview,
        review_note: reviewNote,
      })
      .eq('wilaya_code', wilayaCode)
      .select()
      .single();
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json(data);
  });

  // Admin: Store Settings Update
  app.put('/api/admin/settings', requireAdmin, async (req: AdminRequest, res) => {
    const b = req.body || {};
    const instagramUrl = String(b.instagram_url || '').trim();
    const facebookUrl = String(b.facebook_url || '').trim();
    const tiktokUrl = String(b.tiktok_url || '').trim();
    for (const url of [instagramUrl, facebookUrl, tiktokUrl].filter(Boolean)) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          res.status(400).json({ error: 'Social URLs must use http:// or https://' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'Invalid social URL format' });
        return;
      }
    }
    const patch = {
      store_name: String(b.store_name || 'Deco House').trim(),
      phone: String(b.phone || '').trim(),
      whatsapp_number: String(b.whatsapp_number || '').trim(),
      instagram_url: instagramUrl,
      facebook_url: facebookUrl,
      tiktok_url: tiktokUrl,
      support_email: String(b.support_email || '').trim(),
    };

    const { data, error } = await req.supabaseClient!
      .from('store_settings')
      .update(patch)
      .eq('id', 1)
      .select()
      .single();
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.json(data);
  });

  // Admin: Test WhatsApp Business Cloud API (logs directly to Supabase notification_logs)
  app.post('/api/admin/whatsapp-test', requireAdmin, async (req: AdminRequest, res) => {
    const db = req.supabaseClient!;
    const { data: settingsRow } = await db.from('store_settings').select('whatsapp_number').eq('id', 1).maybeSingle();
    const recipient = process.env.WHATSAPP_RECIPIENT_PHONE || settingsRow?.whatsapp_number || '+213660131093';
    const result = await sendWhatsAppOrderNotification(
      {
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
      },
      recipient
    );

    await db.from('notification_logs').insert({
      order_id: null,
      order_number: 'TEST-WHATSAPP',
      channel: 'whatsapp',
      recipient,
      status: result.status,
      error_message: result.error_message,
      provider_response: result.provider_response || null,
    });

    res.json(result);
  });

  // Vite dev middleware vs static production build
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
      const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');
      const publicConfigScript = `<script>window.__DECO_PUBLIC_CONFIG__=${JSON.stringify({
        supabaseUrl: SUPABASE_URL,
        supabasePublishableKey: SUPABASE_PUBLIC_KEY,
      }).replace(/</g, '\\u003c')};</script>`;
      const injectedHtml = rawHtml.replace('</head>', `${publicConfigScript}</head>`);
      res.type('html').send(injectedHtml);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Deco House server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
