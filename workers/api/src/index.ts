export interface Env {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_BUSINESS_ACCOUNT_ID?: string;
  WHATSAPP_RECIPIENT_PHONE?: string;
  ALLOWED_ORIGIN?: string;
}

function getSupabasePublicKey(env: Env): string {
  return (env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || '').trim();
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowed = env.ALLOWED_ORIGIN
    ? env.ALLOWED_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
    : [];
  const allowOrigin = allowed.length === 0 || allowed.includes(origin) ? origin || '*' : allowed[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}

function normalizePhone(raw: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  return digits.startsWith('213') ? '0' + digits.slice(3) : digits;
}

function isValidAlgerianPhone(raw: string): boolean {
  const normalized = normalizePhone(raw);
  return /^0[567][0-9]{8}$/.test(normalized) || /^0[234][0-9]{7}$/.test(normalized);
}

async function sendWhatsAppNotification(
  env: Env,
  recipient: string,
  messageText: string
): Promise<{ status: 'sent' | 'failed' | 'skipped_unconfigured'; error_message: string | null; provider_response?: unknown }> {
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    return {
      status: 'skipped_unconfigured',
      error_message: 'WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID is missing in Cloudflare Worker secrets.',
    };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(env.WHATSAPP_PHONE_NUMBER_ID)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: recipient.replace(/[^0-9]/g, ''),
          type: 'text',
          text: { preview_url: false, body: messageText },
        }),
      }
    );
    const data = (await response.json()) as { error?: { message?: string } };
    if (!response.ok) {
      return {
        status: 'failed',
        error_message: data?.error?.message || `HTTP ${response.status}`,
        provider_response: data,
      };
    }
    return { status: 'sent', error_message: null, provider_response: data };
  } catch (err) {
    return {
      status: 'failed',
      error_message: err instanceof Error ? err.message : 'Network error calling Meta Graph API',
    };
  }
}

async function supabaseRest(env: Env, path: string, init: RequestInit = {}, useServiceRole = true) {
  const publicKey = getSupabasePublicKey(env);
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const key = useServiceRole && serviceKey ? serviceKey : publicKey;
  return fetch(`${env.SUPABASE_URL}${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const publicKey = getSupabasePublicKey(env);

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse(
        {
          ok: true,
          runtime: 'cloudflare-worker',
          supabaseConfigured: Boolean(env.SUPABASE_URL && publicKey),
          whatsappConfigured: Boolean(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID),
        },
        200,
        cors
      );
    }

    if (url.pathname === '/api/orders' && request.method === 'POST') {
      if (!env.SUPABASE_URL || (!publicKey && !env.SUPABASE_SERVICE_ROLE_KEY)) {
        return jsonResponse({ error: 'Supabase credentials are not configured on Worker' }, 503, cors);
      }

      const body = (await request.json()) as {
        idempotencyKey?: string;
        firstName?: string;
        lastName?: string;
        phone?: string;
        wilayaCode?: number;
        commune?: string;
        deliveryMethod?: 'home' | 'office';
        address?: string;
        items?: { productId: string; quantity: number }[];
      };

      const cleanPhone = normalizePhone(body.phone || '');
      const wilayaCode = Number(body.wilayaCode);
      const deliveryMethod = body.deliveryMethod;
      const address = (body.address || '').trim();
      const items = Array.isArray(body.items) ? body.items : [];

      if (!body.firstName?.trim() || !body.lastName?.trim() || !body.commune?.trim()) {
        return jsonResponse({ error: 'Missing required customer fields' }, 400, cors);
      }
      if (!isValidAlgerianPhone(cleanPhone)) {
        return jsonResponse({ error: 'Valid Algerian phone number is required' }, 400, cors);
      }
      if (!Number.isInteger(wilayaCode) || wilayaCode < 1 || wilayaCode > 58) {
        return jsonResponse({ error: 'Valid wilaya selection is required' }, 400, cors);
      }
      if (deliveryMethod !== 'home' && deliveryMethod !== 'office') {
        return jsonResponse({ error: 'Invalid delivery method' }, 400, cors);
      }
      if (deliveryMethod === 'home' && address.length < 3) {
        return jsonResponse({ error: 'Delivery address is required for home delivery' }, 400, cors);
      }
      if (items.length === 0) {
        return jsonResponse({ error: 'Cart cannot be empty' }, 400, cors);
      }

      // 1. Atomic order creation inside Supabase PostgreSQL
      const rpcRes = await supabaseRest(
        env,
        '/rest/v1/rpc/create_order_atomic',
        {
          method: 'POST',
          body: JSON.stringify({
            p_idempotency_key: body.idempotencyKey || null,
            p_first_name: body.firstName.trim(),
            p_last_name: body.lastName.trim(),
            p_phone: cleanPhone,
            p_wilaya_code: Number(body.wilayaCode),
            p_commune: body.commune.trim(),
            p_delivery_method: body.deliveryMethod,
            p_address: body.deliveryMethod === 'home' ? (body.address || '').trim() : null,
            p_items: body.items || [],
          }),
        },
        Boolean(env.SUPABASE_SERVICE_ROLE_KEY)
      );

      const rpcData = (await rpcRes.json()) as Record<string, unknown>;
      if (!rpcRes.ok) {
        return jsonResponse({ error: rpcData?.message || 'Order creation failed' }, 400, cors);
      }

      if (!rpcData.deduplicated && env.SUPABASE_SERVICE_ROLE_KEY) {
        const orderId = String(rpcData.id);
        const orderNumber = String(rpcData.order_number);
        const itemsRes = await supabaseRest(
          env,
          `/rest/v1/order_items?order_id=eq.${encodeURIComponent(orderId)}&select=product_name_ar,quantity,unit_price`
        );
        const items = (await itemsRes.json()) as { product_name_ar: string; quantity: number; unit_price: number }[];
        const recipient = env.WHATSAPP_RECIPIENT_PHONE || '+213660131093';
        const deliveryLabel = body.deliveryMethod === 'home' ? 'التوصيل للمنزل' : 'مكتب شركة الشحن';
        const itemsText = Array.isArray(items)
          ? items.map((i) => `• ${i.product_name_ar} × ${i.quantity} (${i.unit_price} دج)`).join('\n')
          : '';
        const msg = [
          `طلب جديد - Deco House`,
          `رقم الطلب: ${orderNumber}`,
          `الزبون: ${body.firstName} ${body.lastName}`,
          `الهاتف: ${cleanPhone}`,
          `الولاية والبلدية: ${rpcData.wilaya_name} - ${body.commune}`,
          `طريقة التوصيل: ${deliveryLabel}${body.address ? ` (${body.address})` : ''}`,
          `المنتجات:\n${itemsText}`,
          `تكلفة التوصيل: ${rpcData.delivery_fee} دج`,
          `المبلغ الإجمالي: ${rpcData.total_amount} دج`,
        ].join('\n');

        const waResult = await sendWhatsAppNotification(env, recipient, msg);

        await supabaseRest(env, `/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            whatsapp_status: waResult.status,
            whatsapp_error: waResult.error_message,
          }),
        });

        await supabaseRest(env, '/rest/v1/notification_logs', {
          method: 'POST',
          body: JSON.stringify({
            order_id: orderId,
            order_number: orderNumber,
            channel: 'whatsapp',
            recipient,
            status: waResult.status,
            error_message: waResult.error_message,
            provider_response: waResult.provider_response || null,
          }),
        });
      }

      return jsonResponse(rpcData, 201, cors);
    }

    if (url.pathname === '/api/admin/whatsapp-test' && request.method === 'POST') {
      if (!env.SUPABASE_URL || !publicKey) {
        return jsonResponse({ error: 'Supabase public key is not configured on Worker' }, 503, cors);
      }

      const auth = request.headers.get('Authorization') || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      if (!token) return jsonResponse({ error: 'Unauthorized' }, 401, cors);

      const userRes = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
        headers: { apikey: publicKey, Authorization: `Bearer ${token}` },
      });
      if (!userRes.ok) return jsonResponse({ error: 'Invalid session' }, 401, cors);
      const user = (await userRes.json()) as { id?: string };
      if (!user.id) return jsonResponse({ error: 'Invalid user session' }, 401, cors);

      const profileRes = await fetch(
        `${env.SUPABASE_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
        {
          headers: {
            apikey: publicKey,
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.pgrst.object+json',
          },
        }
      );
      if (!profileRes.ok) {
        return jsonResponse({ error: 'Failed to verify admin profile' }, 403, cors);
      }
      const profile = (await profileRes.json()) as { role?: string };
      if (profile.role !== 'admin') {
        return jsonResponse({ error: 'Admin role required' }, 403, cors);
      }

      const recipient = env.WHATSAPP_RECIPIENT_PHONE || '+213660131093';
      const result = await sendWhatsAppNotification(
        env,
        recipient,
        'اختبار إشعار WhatsApp Business Cloud API من لوحة إدارة Deco House.'
      );

      // Persist log entry using caller's verified admin JWT
      await fetch(`${env.SUPABASE_URL}/rest/v1/notification_logs`, {
        method: 'POST',
        headers: {
          apikey: publicKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order_id: null,
          order_number: 'TEST-WHATSAPP',
          channel: 'whatsapp',
          recipient,
          status: result.status,
          error_message: result.error_message,
          provider_response: result.provider_response || null,
        }),
      });

      return jsonResponse(result, 200, cors);
    }

    return jsonResponse({ error: 'Not found' }, 404, cors);
  },
};
