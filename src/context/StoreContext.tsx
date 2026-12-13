import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  INITIAL_CATEGORIES,
  INITIAL_DELIVERY_RATES,
  INITIAL_PRODUCTS,
  INITIAL_STORE_SETTINGS,
} from '../data/seedData';
import { isSupabaseClientConfigured, supabase } from '../lib/supabase';
import { scheduleSmoothScrollToY } from '../utils/smoothScroll';
import type { CartItem, Category, DeliveryRate, Product, StoreSettings } from '../types/store';

interface StoreContextValue {
  categories: Category[];
  products: Product[];
  deliveryRates: DeliveryRate[];
  settings: StoreSettings;
  dataSource: 'supabase' | 'unconfigured' | 'error';
  loading: boolean;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  isCartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  addToCart: (productId: string, quantity?: number) => { ok: boolean; reason?: 'out_of_stock' | 'limit' };
  updateCartQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  refreshStore: () => Promise<void>;
  currentPath: string;
  navigate: (to: string, options?: { scrollTop?: boolean }) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);
const CART_KEY = 'deco_house_cart_v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [deliveryRates, setDeliveryRates] = useState<DeliveryRate[]>(INITIAL_DELIVERY_RATES);
  const [settings, setSettings] = useState<StoreSettings>(INITIAL_STORE_SETTINGS);
  const [dataSource, setDataSource] = useState<'supabase' | 'unconfigured' | 'error'>(
    isSupabaseClientConfigured ? 'supabase' : 'unconfigured'
  );
  const [loading, setLoading] = useState(true);
  const [isCartDrawerOpen, setCartDrawerOpen] = useState(false);

  const [currentPath, setCurrentPath] = useState<string>(() => {
    return window.location.pathname + window.location.search;
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { scrollTop?: boolean }) => {
    if (to === window.location.pathname + window.location.search) return;
    window.history.pushState({}, '', to);
    setCurrentPath(to);
    if (options?.scrollTop !== false) {
      scheduleSmoothScrollToY(0);
    }
  }, []);

  const loadFromDirectSupabase = useCallback(async (): Promise<boolean> => {
    if (!isSupabaseClientConfigured || !supabase) return false;
    const [catsRes, prodsRes, ratesRes, settingsRes] = await Promise.all([
      supabase.from('categories').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
      supabase.from('products').select('*').eq('is_published', true).order('created_at', { ascending: false }),
      supabase.from('delivery_rates').select('*').eq('is_active', true).order('wilaya_code', { ascending: true }),
      supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
    ]);

    if (catsRes.error || prodsRes.error || ratesRes.error) {
      setDataSource('error');
      return false;
    }

    if (catsRes.data && catsRes.data.length > 0) setCategories(catsRes.data);
    if (prodsRes.data && prodsRes.data.length > 0) setProducts(prodsRes.data);
    if (ratesRes.data && ratesRes.data.length > 0) setDeliveryRates(ratesRes.data);
    if (settingsRes.data) setSettings(settingsRes.data);
    setDataSource('supabase');
    return true;
  }, []);

  const refreshStore = useCallback(async () => {
    try {
      const res = await fetch('/api/store/bootstrap');
      const contentType = res.headers.get('content-type') || '';

      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (data.source === 'supabase') {
          if (Array.isArray(data.categories)) setCategories(data.categories);
          if (Array.isArray(data.products)) setProducts(data.products);
          if (Array.isArray(data.deliveryRates)) setDeliveryRates(data.deliveryRates);
          if (data.settings) setSettings(data.settings);
          setDataSource('supabase');
          return;
        }
      }

      if (isSupabaseClientConfigured && supabase) {
        const ok = await loadFromDirectSupabase();
        if (ok) return;
      }

      if (res.status === 503) {
        setDataSource('unconfigured');
      } else {
        setDataSource(isSupabaseClientConfigured ? 'error' : 'unconfigured');
      }
    } catch {
      if (isSupabaseClientConfigured && supabase) {
        await loadFromDirectSupabase();
      } else {
        setDataSource('unconfigured');
      }
    } finally {
      setLoading(false);
    }
  }, [loadFromDirectSupabase]);

  useEffect(() => {
    refreshStore();
  }, [refreshStore]);

  const addToCart = useCallback(
    (productId: string, quantity = 1): { ok: boolean; reason?: 'out_of_stock' | 'limit' } => {
      const product = products.find((p) => p.id === productId);
      if (!product || product.stock_quantity <= 0) {
        return { ok: false, reason: 'out_of_stock' };
      }
      const existing = cart.find((c) => c.productId === productId);
      const nextQty = (existing?.quantity || 0) + quantity;
      if (nextQty > product.stock_quantity) {
        return { ok: false, reason: 'limit' };
      }
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.productId === productId);
        if (idx === -1) return [...prev, { productId, quantity }];
        const copy = [...prev];
        copy[idx] = { productId, quantity: nextQty };
        return copy;
      });
      return { ok: true };
    },
    [cart, products]
  );

  const updateCartQuantity = useCallback(
    (productId: string, quantity: number) => {
      const product = products.find((p) => p.id === productId);
      if (quantity <= 0) {
        setCart((prev) => prev.filter((i) => i.productId !== productId));
        return;
      }
      const maxStock = product ? product.stock_quantity : quantity;
      const clamped = Math.min(quantity, Math.max(1, maxStock));
      setCart((prev) => prev.map((i) => (i.productId === productId ? { ...i, quantity: clamped } : i)));
    },
    [products]
  );

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartSubtotal = cart.reduce((sum, item) => {
    const prod = products.find((p) => p.id === item.productId);
    return sum + (prod ? prod.price * item.quantity : 0);
  }, 0);

  return (
    <StoreContext.Provider
      value={{
        categories,
        products,
        deliveryRates,
        settings,
        dataSource,
        loading,
        cart,
        cartCount,
        cartSubtotal,
        isCartDrawerOpen,
        setCartDrawerOpen,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        refreshStore,
        currentPath,
        navigate,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
