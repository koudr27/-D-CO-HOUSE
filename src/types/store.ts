export type Language = 'ar' | 'fr';

export type OrderStatus =
  | 'New'
  | 'Confirmed'
  | 'Preparing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled';

export type DeliveryMethod = 'home' | 'office';

export interface Category {
  id: string;
  slug: string;
  name_ar: string;
  name_fr: string;
  description_ar: string;
  description_fr: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  category_id: string;
  slug: string;
  name_ar: string;
  name_fr: string;
  description_ar: string;
  description_fr: string;
  price: number;
  is_demo_price: boolean;
  stock_quantity: number;
  image_url: string;
  is_published: boolean;
  is_featured: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface DeliveryRate {
  id: string;
  wilaya_code: number;
  wilaya_name_fr: string;
  wilaya_name_ar: string;
  home_price: number | null;
  office_price: number | null;
  is_active: boolean;
  needs_review: boolean;
  review_note: string | null;
}

export interface StoreSettings {
  id: number;
  store_name: string;
  phone: string;
  whatsapp_number: string;
  instagram_url: string;
  facebook_url: string;
  tiktok_url: string;
  support_email: string;
}

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name_ar: string;
  product_name_fr: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface Order {
  id: string;
  order_number: string;
  idempotency_key?: string;
  customer_first_name: string;
  customer_last_name: string;
  customer_phone: string;
  wilaya_code: number;
  wilaya_name: string;
  commune: string;
  delivery_method: DeliveryMethod;
  address: string | null;
  subtotal: number;
  delivery_fee: number;
  total_amount: number;
  status: OrderStatus;
  payment_method: 'COD';
  whatsapp_status: 'pending' | 'sent' | 'failed' | 'skipped_unconfigured';
  whatsapp_error?: string | null;
  created_at: string;
  updated_at?: string;
  items?: OrderItem[];
}

export interface NotificationLog {
  id: string;
  order_id: string | null;
  order_number: string;
  channel: 'whatsapp';
  recipient: string;
  status: 'sent' | 'failed' | 'skipped_unconfigured';
  error_message: string | null;
  created_at: string;
}
