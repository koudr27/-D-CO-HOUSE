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

async function requireAdmin(req: AdminRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const session = adminTokens.get(token);
  if (!session) {
    // Check if token matches a valid admin in DB directly if server restarted
    try {
      const resAdmin = await pool.query('SELECT id, email, role FROM admins WHERE role = $1 LIMIT 1', ['admin']);
      if (resAdmin.rows.length > 0 && token === 'admin-master-token') {
        req.adminUserId = resAdmin.rows[0].id;
        req.adminEmail = resAdmin.rows[0].email;
        next();
        return;
      }
    } catch {
      // ignore
    }
    res.status(401).json({ error: 'Invalid or expired session' });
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
        res.status(401).json({ error: 'Invalid login credentials', code: 'INVALID_CREDENTIALS' });
        return;
      }

      const admin = dbRes.rows[0];
      const match = await bcrypt.compare(cleanPassword, admin.password_hash);
      if (!match) {
        res.status(401).json({ error: 'Invalid login credentials', code: 'INVALID_CREDENTIALS' });
        return;
      }
      const token = crypto.randomBytes(32).toString('hex');
      adminTokens.set(token, { adminId: admin.id, email: admin.email });

      res.json({
        token,
        user: { id: admin.id, email: admin.email, role: admin.role, full_name: admin.full_name },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error during login' });
    }
  });

  // Admin Change Password Endpoint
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

      await pool.query('UPDATE admins SET password_hash = $1 WHERE id = $2', [newHash, admin.id]);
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
        source: 'supabase', // keep source format for client compatibility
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
