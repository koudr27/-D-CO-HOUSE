import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderTree,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageSquareWarning,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldAlert,
  ShoppingCart,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { formatCurrency, STATUS_LABELS } from '../i18n/translations';
import type {
  Category,
  DeliveryRate,
  NotificationLog,
  Order,
  OrderStatus,
  Product,
  StoreSettings,
} from '../types/store';
import { SafeImage } from '../components/SafeImage';
import { isSafeHttpUrl, isSafeImageUrl } from '../utils/safeUrl';

type AdminTab = 'dashboard' | 'products' | 'categories' | 'orders' | 'delivery' | 'settings';

function normalizeAuthEmail(raw: string): string {
  return raw.replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\s]/g, '').toLowerCase();
}

export function AdminPage() {
  const { lang, t } = useLanguage();
  const { refreshStore, navigate } = useStore();

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState<string>('');
  const [authEmail, setAuthEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authDiagnosticHint, setAuthDiagnosticHint] = useState<string | null>(null);
  const [sendingForgotPassword, setSendingForgotPassword] = useState(false);
  const [forgotPasswordMessage, setForgotPasswordMessage] = useState<string | null>(null);
  const manualLoginInFlightRef = useRef(false);
  const passwordChangeInFlightRef = useRef(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [loadingData, setLoadingData] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Admin data
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [deliveryRates, setDeliveryRates] = useState<DeliveryRate[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settingsForm, setSettingsForm] = useState<StoreSettings | null>(null);
  const [notificationLogs, setNotificationLogs] = useState<NotificationLog[]>([]);
  const [whatsappConfigured, setWhatsappConfigured] = useState(false);

  // Product & Category editors
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Partial<Category> | null>(null);

  // Delivery filter & inline edits
  const [showReviewOnly, setShowReviewOnly] = useState(false);
  const [rateDrafts, setRateDrafts] = useState<
    Record<number, { home: string; office: string; active: boolean }>
  >({});

  // Quick inline stock edits per product
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [savingStockId, setSavingStockId] = useState<string | null>(null);

  // Admin password change state (strictly verified & updated via Neon PostgreSQL + bcrypt)
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordChangeError, setPasswordChangeError] = useState<string | null>(null);
  const [passwordChangeSuccess, setPasswordChangeSuccess] = useState<string | null>(null);
  const [sendingAdminResetEmail, setSendingAdminResetEmail] = useState(false);
  const [adminResetEmailStatus, setAdminResetEmailStatus] = useState<string | null>(null);

  // Admin email change state (6-digit OTP verified via Resend & Neon PostgreSQL)
  const [emailChangeOpen, setEmailChangeOpen] = useState(false);
  const [emailChangeStep, setEmailChangeStep] = useState<1 | 2>(1);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [emailChangePassword, setEmailChangePassword] = useState('');
  const [showEmailChangePw, setShowEmailChangePw] = useState(false);
  const [emailChangeOtp, setEmailChangeOtp] = useState('');
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [verifyingEmailOtp, setVerifyingEmailOtp] = useState(false);
  const [emailChangeError, setEmailChangeError] = useState<string | null>(null);
  const [emailChangeSuccess, setEmailChangeSuccess] = useState<string | null>(null);
  const [emailResendCooldown, setEmailResendCooldown] = useState(0);

  // Orders selection & delete confirmation state
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [deleteConfirmState, setDeleteConfirmState] = useState<
    | { mode: 'single'; order: Order }
    | { mode: 'bulk'; orders: Order[] }
    | null
  >(null);
  const [deletingOrders, setDeletingOrders] = useState(false);
  const selectAllOrdersRef = useRef<HTMLInputElement | null>(null);

  const flashStatus = useCallback((msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  }, []);

  const flashError = useCallback((msg: string) => {
    setStatusMessage(null);
    setErrorMessage(msg);
  }, []);

  const clearAdminSessionData = useCallback(() => {
    setCategories([]);
    setProducts([]);
    setDeliveryRates([]);
    setOrders([]);
    setSettingsForm(null);
    setNotificationLogs([]);
    setEditingProduct(null);
    setEditingCategory(null);
    setRateDrafts({});
    setStockDrafts({});
    setCurrentAdminPassword('');
    setNewAdminPassword('');
    setConfirmAdminPassword('');
    setPasswordChangeError(null);
    setPasswordChangeSuccess(null);
    setEmailChangeOpen(false);
    setEmailChangeStep(1);
    setNewAdminEmail('');
    setEmailChangePassword('');
    setShowEmailChangePw(false);
    setEmailChangeOtp('');
    setEmailChangeError(null);
    setEmailChangeSuccess(null);
    setEmailResendCooldown(0);
    setSelectedOrderIds([]);
    setDeleteConfirmState(null);
    setDeletingOrders(false);
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);

  const adminFetch = useCallback(
    (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (authToken && authToken !== 'cookie-session') {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      return fetch(input, {
        ...init,
        credentials: 'include',
        headers,
      });
    },
    [authToken]
  );

  const verifyAdminSession = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin/me', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!res.ok) {
        setAuthToken(null);
        setVerifiedEmail('');
        clearAdminSessionData();
        return false;
      }
      const data = await res.json();
      setAuthToken('cookie-session');
      setVerifiedEmail(data.email || '');
      setAuthError(null);
      return true;
    } catch {
      return false;
    }
  }, [clearAdminSessionData]);

  useEffect(() => {
    verifyAdminSession().finally(() => setAuthLoading(false));
  }, [verifyAdminSession]);

  useEffect(() => {
    if (emailResendCooldown <= 0) return;
    const timer = setInterval(() => {
      setEmailResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [emailResendCooldown]);

  const loadOverview = useCallback(async () => {
    if (!authToken) return;
    setLoadingData(true);
    setErrorMessage(null);
    try {
      const res = await adminFetch('/api/admin/overview');

      if (res.status === 401) {
        setAuthToken(null);
        clearAdminSessionData();
        setAuthError(lang === 'ar' ? 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' : 'Session expirée, veuillez vous reconnecter.');
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        flashError(data.error || 'Failed to load admin data');
        return;
      }

      setCategories(data.categories || []);
      setProducts(data.products || []);
      setDeliveryRates(data.deliveryRates || []);
      const loadedOrders = data.orders || [];
      setOrders(loadedOrders);
      const loadedOrderIds = new Set(loadedOrders.map((o: Order) => o.id));
      setSelectedOrderIds((prev) => prev.filter((id) => loadedOrderIds.has(id)));
      setSettingsForm(data.settings || null);
      setNotificationLogs(data.notificationLogs || []);
      setWhatsappConfigured(Boolean(data.whatsappConfigured));

      const drafts: Record<number, { home: string; office: string; active: boolean }> = {};
      for (const r of data.deliveryRates || []) {
        drafts[r.wilaya_code] = {
          home: r.home_price === null ? '' : String(r.home_price),
          office: r.office_price === null ? '' : String(r.office_price),
          active: Boolean(r.is_active),
        };
      }
      setRateDrafts(drafts);

      const sDrafts: Record<string, string> = {};
      for (const p of data.products || []) {
        sDrafts[p.id] = String(p.stock_quantity);
      }
      setStockDrafts(sDrafts);
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to load admin data');
    } finally {
      setLoadingData(false);
    }
  }, [authToken, clearAdminSessionData, flashError, lang]);

  useEffect(() => {
    if (authToken) {
      loadOverview();
    }
  }, [authToken, loadOverview]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthDiagnosticHint(null);
    const cleanEmail = normalizeAuthEmail(authEmail);
    if (!cleanEmail) {
      setAuthError(lang === 'ar' ? 'يرجى إدخال البريد الإلكتروني بشكل صحيح.' : 'Veuillez saisir une adresse e-mail valide.');
      return;
    }
    if (!password) {
      setAuthError(lang === 'ar' ? 'يرجى إدخال كلمة المرور.' : 'Veuillez saisir votre mot de passe.');
      return;
    }
    if (cleanEmail !== authEmail) {
      setAuthEmail(cleanEmail);
    }
    setAuthSubmitting(true);
    manualLoginInFlightRef.current = true;

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || (lang === 'ar' ? 'بيانات الدخول غير صحيحة.' : 'Identifiants invalides.'));
        return;
      }
      setAuthToken(data.token || 'cookie-session');
      setVerifiedEmail(data.user.email);
      setAuthError(null);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Network error');
    } finally {
      manualLoginInFlightRef.current = false;
      setAuthSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await adminFetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setVerifiedEmail('');
    setPassword('');
    clearAdminSessionData();
  };

  const handleImageUpload = async (file: File) => {
    if (!authToken) return;
    if (file.size > 3 * 1024 * 1024) {
      flashError(lang === 'ar' ? 'يجب أن يكون حجم الصورة أقل من 3 ميغابايت' : 'L’image doit faire moins de 3 Mo');
      return;
    }

    setUploadingImage(true);
    try {
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await adminFetch('/api/admin/upload-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, dataUrl }),
      });

      const data = await res.json();
      if (!res.ok) {
        flashError(data.error || 'Failed to upload image');
        return;
      }

      setEditingProduct((prev) => (prev ? { ...prev, image_url: data.url } : prev));
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !editingProduct) return;

    const cleanImageUrl = String(editingProduct.image_url || '').trim();
    if (!isSafeImageUrl(cleanImageUrl)) {
      flashError(
        lang === 'ar'
          ? 'رابط الصورة غير صالح (يجب أن يبدأ بـ https:// أو /)'
          : 'URL d’image invalide (doit commencer par https:// ou /)'
      );
      return;
    }

    const payload = {
      category_id: editingProduct.category_id || null,
      slug: String(editingProduct.slug || `item-${Date.now()}`)
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-'),
      name_ar: String(editingProduct.name_ar || '').trim(),
      name_fr: String(editingProduct.name_fr || '').trim(),
      description_ar: String(editingProduct.description_ar || '').trim(),
      description_fr: String(editingProduct.description_fr || '').trim(),
      price: Number(editingProduct.price || 0),
      is_demo_price: Boolean(editingProduct.is_demo_price),
      stock_quantity: Math.max(0, Math.floor(Number(editingProduct.stock_quantity || 0))),
      image_url: cleanImageUrl,
      is_published: editingProduct.is_published !== false,
      is_featured: Boolean(editingProduct.is_featured),
    };

    const isEdit = Boolean(editingProduct.id);
    const url = isEdit ? `/api/admin/products/${editingProduct.id}` : '/api/admin/products';
    const method = isEdit ? 'PUT' : 'POST';

    try {
      const res = await adminFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        flashError(data.error || 'Failed to save product');
        return;
      }

      setEditingProduct(null);
      await loadOverview();
      await refreshStore();
      flashStatus(lang === 'ar' ? 'تم حفظ المنتج بنجاح' : 'Produit enregistré');
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to save product');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!authToken) return;
    try {
      const res = await adminFetch(`/api/admin/products/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        flashError(data.error || 'Failed to delete product');
        return;
      }
      await loadOverview();
      await refreshStore();
      flashStatus(lang === 'ar' ? 'تم حذف المنتج' : 'Produit supprimé');
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to delete product');
    }
  };

  const handleToggleProductVisibility = async (p: Product) => {
    if (!authToken) return;
    try {
      const res = await adminFetch(`/api/admin/products/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...p, is_published: !p.is_published }),
      });
      if (!res.ok) {
        const data = await res.json();
        flashError(data.error || 'Failed to update visibility');
        return;
      }
      await loadOverview();
      await refreshStore();
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to update visibility');
    }
  };

  const handleSaveProductStock = async (product: Product, explicitQty?: number) => {
    if (!authToken || savingStockId) return;
    const raw = explicitQty !== undefined ? explicitQty : Number(stockDrafts[product.id] ?? product.stock_quantity);
    if (!Number.isFinite(raw)) {
      flashError(lang === 'ar' ? 'يرجى إدخال كمية مخزون صحيحة' : 'Veuillez saisir une quantité valide');
      return;
    }
    const nextQty = Math.max(0, Math.floor(raw));
    setSavingStockId(product.id);
    try {
      const res = await adminFetch(`/api/admin/products/${product.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...product, stock_quantity: nextQty }),
      });
      if (!res.ok) {
        const data = await res.json();
        flashError(data.error || 'Failed to save stock');
        return;
      }
      setProducts((prev) =>
        prev.map((item) => (item.id === product.id ? { ...item, stock_quantity: nextQty } : item))
      );
      setStockDrafts((prev) => ({ ...prev, [product.id]: String(nextQty) }));
      await refreshStore();
      flashStatus(t.admin.stock.savedMsg);
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to save stock');
    } finally {
      setSavingStockId(null);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !editingCategory) return;

    const cleanCategoryImg = String(editingCategory.image_url || '').trim();
    if (cleanCategoryImg && !isSafeImageUrl(cleanCategoryImg)) {
      flashError(
        lang === 'ar'
          ? 'رابط صورة التصنيف غير صالح (يجب أن يبدأ بـ https:// أو /)'
          : 'URL d’image de catégorie invalide (doit commencer par https:// ou /)'
      );
      return;
    }

    const payload = {
      slug: String(editingCategory.slug || `cat-${Date.now()}`)
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-'),
      name_ar: String(editingCategory.name_ar || '').trim(),
      name_fr: String(editingCategory.name_fr || '').trim(),
      description_ar: String(editingCategory.description_ar || '').trim(),
      description_fr: String(editingCategory.description_fr || '').trim(),
      image_url: cleanCategoryImg,
      sort_order: Number(editingCategory.sort_order || 10),
      is_active: editingCategory.is_active !== false,
    };

    const isEdit = Boolean(editingCategory.id);
    const url = isEdit ? `/api/admin/categories/${editingCategory.id}` : '/api/admin/categories';
    const method = isEdit ? 'PUT' : 'POST';

    try {
      const res = await adminFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        flashError(data.error || 'Failed to save category');
        return;
      }

      setEditingCategory(null);
      await loadOverview();
      await refreshStore();
      flashStatus(lang === 'ar' ? 'تم حفظ التصنيف' : 'Catégorie enregistrée');
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to save category');
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (!authToken) return;
    try {
      const res = await adminFetch(`/api/admin/categories/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json();
        flashError(data.error || 'Failed to delete category');
        return;
      }
      await loadOverview();
      await refreshStore();
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to delete category');
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus) => {
    if (!authToken) return;
    try {
      const res = await adminFetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = await res.json();
        flashError(data.error || 'Failed to update order status');
        return;
      }
      await loadOverview();
      flashStatus(lang === 'ar' ? 'تم تحديث حالة الطلب' : 'Statut mis à jour');
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to update order status');
    }
  };

  const toggleOrderSelection = useCallback((orderId: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  }, []);

  const visibleOrderIds = useMemo(() => orders.map((o) => o.id), [orders]);

  const allVisibleOrdersSelected =
    visibleOrderIds.length > 0 && visibleOrderIds.every((id) => selectedOrderIds.includes(id));

  const someVisibleOrdersSelected =
    visibleOrderIds.some((id) => selectedOrderIds.includes(id)) && !allVisibleOrdersSelected;

  const selectedOrdersList = useMemo(
    () => orders.filter((o) => selectedOrderIds.includes(o.id)),
    [orders, selectedOrderIds]
  );

  useEffect(() => {
    if (selectAllOrdersRef.current) {
      selectAllOrdersRef.current.indeterminate = someVisibleOrdersSelected;
    }
  }, [someVisibleOrdersSelected]);

  useEffect(() => {
    if (!deleteConfirmState) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deletingOrders) {
        setDeleteConfirmState(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteConfirmState, deletingOrders]);

  const toggleSelectAllVisibleOrders = useCallback(() => {
    if (visibleOrderIds.length === 0) return;
    setSelectedOrderIds((prev) => {
      const allSelected = visibleOrderIds.every((id) => prev.includes(id));
      if (allSelected) {
        const visibleSet = new Set(visibleOrderIds);
        return prev.filter((id) => !visibleSet.has(id));
      }
      const next = new Set(prev);
      for (const id of visibleOrderIds) {
        next.add(id);
      }
      return Array.from(next);
    });
  }, [visibleOrderIds]);

  const handleConfirmDeleteOrders = async () => {
    if (!authToken || !deleteConfirmState || deletingOrders) return;

    const targetOrders =
      deleteConfirmState.mode === 'single' ? [deleteConfirmState.order] : deleteConfirmState.orders;
    const targetIds = targetOrders.map((o) => o.id);
    if (targetIds.length === 0) {
      setDeleteConfirmState(null);
      return;
    }

    setDeletingOrders(true);
    try {
      let res: Response;
      if (deleteConfirmState.mode === 'single') {
        res = await adminFetch(`/api/admin/orders/${targetOrders[0].id}`, {
          method: 'DELETE',
        });
      } else {
        res = await adminFetch('/api/admin/orders/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderIds: targetIds }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        flashError(data.error || t.admin.orders.deleteGenericError);
        setDeleteConfirmState(null);
        return;
      }

      const deletedIds: string[] = data.deletedIds || targetIds;
      const deletedSet = new Set(deletedIds);
      setOrders((prev) => prev.filter((o) => !deletedSet.has(o.id)));
      setNotificationLogs((prev) =>
        prev.filter((log) => !log.order_id || !deletedSet.has(log.order_id))
      );
      setSelectedOrderIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      setDeleteConfirmState(null);

      if (deleteConfirmState.mode === 'single') {
        flashStatus(`${t.admin.orders.singleDeletedSuccess} ${deleteConfirmState.order.order_number}`);
      } else {
        flashStatus(`${t.admin.orders.bulkDeletedSuccess} ${deletedIds.length}`);
      }
    } catch (err) {
      flashError(err instanceof Error ? err.message : t.admin.orders.deleteGenericError);
      setDeleteConfirmState(null);
    } finally {
      setDeletingOrders(false);
    }
  };

  const handleSaveDeliveryRate = async (rate: DeliveryRate) => {
    if (!authToken) return;
    const draft = rateDrafts[rate.wilaya_code];
    if (!draft) return;

    try {
      const res = await adminFetch(`/api/admin/delivery-rates/${rate.wilaya_code}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          home_price: draft.home === '' ? null : Number(draft.home),
          office_price: draft.office === '' ? null : Number(draft.office),
          is_active: draft.active,
          needs_review: draft.home === '' && draft.office === '',
          review_note: draft.home === '' || draft.office === '' ? rate.review_note : null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        flashError(data.error || 'Failed to update delivery rate');
        return;
      }
      await loadOverview();
      await refreshStore();
      flashStatus(lang === 'ar' ? 'تم تحديث سعر التوصيل' : 'Tarif mis à jour');
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to update delivery rate');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !settingsForm) return;

    const socialUrls = [settingsForm.instagram_url, settingsForm.facebook_url, settingsForm.tiktok_url]
      .map((u) => u.trim())
      .filter(Boolean);
    if (socialUrls.some((u) => !isSafeHttpUrl(u))) {
      flashError(
        lang === 'ar'
          ? 'روابط التواصل الاجتماعي يجب أن تبدأ بـ https:// أو http://'
          : 'Les liens sociaux doivent commencer par https:// ou http://'
      );
      return;
    }

    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store_name: settingsForm.store_name.trim(),
          phone: settingsForm.phone.trim(),
          whatsapp_number: settingsForm.whatsapp_number.trim(),
          instagram_url: settingsForm.instagram_url.trim(),
          facebook_url: settingsForm.facebook_url.trim(),
          tiktok_url: settingsForm.tiktok_url.trim(),
          support_email: settingsForm.support_email.trim(),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        flashError(data.error || 'Failed to update settings');
        return;
      }
      await loadOverview();
      await refreshStore();
      flashStatus(lang === 'ar' ? 'تم حفظ إعدادات المتجر' : 'Paramètres enregistrés');
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'Failed to update settings');
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || changingPassword) return;

    setPasswordChangeError(null);
    setPasswordChangeSuccess(null);

    if (newAdminPassword !== confirmAdminPassword) {
      setPasswordChangeError(t.admin.changePassword.mismatchError);
      return;
    }

    const strongPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
    if (!strongPattern.test(newAdminPassword)) {
      setPasswordChangeError(t.admin.changePassword.weakError);
      return;
    }

    if (newAdminPassword === currentAdminPassword) {
      setPasswordChangeError(t.admin.changePassword.samePasswordError);
      return;
    }

    setChangingPassword(true);
    passwordChangeInFlightRef.current = true;
    try {
      const res = await adminFetch('/api/admin/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: currentAdminPassword,
          newPassword: newAdminPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'WRONG_CURRENT_PASSWORD' || res.status === 401) {
          setPasswordChangeError(t.admin.changePassword.wrongCurrentError);
        } else {
          setPasswordChangeError(data.error || t.admin.changePassword.unauthorizedError);
        }
        return;
      }

      setCurrentAdminPassword('');
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      setPasswordChangeSuccess(t.admin.changePassword.successMsg);
    } catch (err) {
      setPasswordChangeError(err instanceof Error ? err.message : t.admin.changePassword.unauthorizedError);
    } finally {
      passwordChangeInFlightRef.current = false;
      setChangingPassword(false);
    }
  };

  const requestEmailChangeOtp = async (targetEmail: string, currentPw: string) => {
    if (!authToken || sendingEmailOtp) return;
    setEmailChangeError(null);
    setEmailChangeSuccess(null);

    const cleanTargetEmail = normalizeAuthEmail(targetEmail);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTargetEmail)) {
      setEmailChangeError(t.admin.changeEmail.invalidEmailError);
      return;
    }
    if (!currentPw) {
      setEmailChangeError(
        lang === 'ar'
          ? 'يرجى إدخال كلمة المرور الحالية للمتابعة.'
          : 'Veuillez saisir votre mot de passe actuel.'
      );
      return;
    }

    setSendingEmailOtp(true);
    try {
      const res = await adminFetch('/api/admin/email-change/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newEmail: cleanTargetEmail,
          currentPassword: currentPw,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'COOLDOWN_ACTIVE' && typeof data.retryAfterSeconds === 'number') {
          setEmailResendCooldown(data.retryAfterSeconds);
        }
        setEmailChangeError(data.error || 'فشل إرسال رمز التحقق.');
        return;
      }

      setNewAdminEmail(data.newEmail || cleanTargetEmail);
      setEmailChangeStep(2);
      setEmailChangeOtp('');
      setEmailResendCooldown(typeof data.cooldownSeconds === 'number' ? data.cooldownSeconds : 60);
    } catch (err) {
      setEmailChangeError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSendingEmailOtp(false);
    }
  };

  const handleRequestEmailChangeOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestEmailChangeOtp(newAdminEmail, emailChangePassword);
  };

  const handleResendEmailChangeOtp = async () => {
    if (emailResendCooldown > 0 || sendingEmailOtp) return;
    if (!emailChangePassword) {
      setEmailChangeStep(1);
      setEmailChangeError(
        lang === 'ar'
          ? 'يرجى إعادة إدخال كلمة المرور الحالية لإرسال رمز جديد.'
          : 'Veuillez ressaisir votre mot de passe actuel.'
      );
      return;
    }
    await requestEmailChangeOtp(newAdminEmail, emailChangePassword);
  };

  const handleVerifyEmailChangeOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || verifyingEmailOtp) return;
    setEmailChangeError(null);
    setEmailChangeSuccess(null);

    const cleanOtp = emailChangeOtp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setEmailChangeError(t.admin.changeEmail.invalidOtpError);
      return;
    }

    setVerifyingEmailOtp(true);
    try {
      const res = await adminFetch('/api/admin/email-change/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newEmail: normalizeAuthEmail(newAdminEmail),
          otp: cleanOtp,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setEmailChangeError(data.error || 'فشل التحقق من الرمز.');
        return;
      }

      const updatedEmail = data.email || normalizeAuthEmail(newAdminEmail);
      setVerifiedEmail(updatedEmail);
      setEmailChangePassword('');
      setEmailChangeOtp('');
      setNewAdminEmail('');
      setEmailChangeStep(1);
      setEmailChangeOpen(false);
      setEmailResendCooldown(0);
      setEmailChangeSuccess(t.admin.changeEmail.successMsg);
      flashStatus(t.admin.changeEmail.successMsg);
    } catch (err) {
      setEmailChangeError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setVerifyingEmailOtp(false);
    }
  };

  const handleSendAdminResetEmail = async () => {
    setSendingAdminResetEmail(true);
    setAdminResetEmailStatus(null);
    try {
      const targetEmail = verifiedEmail || 'yt742628@gmail.com';
      const res = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminResetEmailStatus(data.error || 'فشل إرسال البريد');
        return;
      }
      setAdminResetEmailStatus(t.admin.resetPasswordPage.emailSentMsg);
    } catch (err) {
      setAdminResetEmailStatus(err instanceof Error ? err.message : 'Failed to send reset email');
    } finally {
      setSendingAdminResetEmail(false);
    }
  };

  const handleForgotPassword = async () => {
    setAuthError(null);
    setForgotPasswordMessage(null);
    const cleanEmail = normalizeAuthEmail(authEmail);
    if (!cleanEmail) {
      setAuthError(t.admin.forgotPasswordError);
      return;
    }
    setSendingForgotPassword(true);
    try {
      const res = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || t.admin.forgotPasswordError);
        return;
      }
      setForgotPasswordMessage(t.admin.forgotPasswordSuccess);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : t.admin.forgotPasswordError);
    } finally {
      setSendingForgotPassword(false);
    }
  };

  const handleTestWhatsApp = async () => {
    if (!authToken) return;
    try {
      const res = await adminFetch('/api/admin/whatsapp-test', {
        method: 'POST',
      });
      if (!res.headers.get('content-type')?.includes('application/json')) {
        flashError(
          lang === 'ar'
            ? 'نقطة اختبار WhatsApp الخادمة غير متاحة في الاستضافة الثابتة.'
            : 'Le point de terminaison serveur WhatsApp est indisponible sur cet hébergement statique.'
        );
        return;
      }
      const data = await res.json();
      await loadOverview();
      if (!res.ok) {
        flashError(data.error || 'WhatsApp test failed');
        return;
      }
      if (data.status === 'sent') {
        flashStatus(lang === 'ar' ? 'تم إرسال إشعار اختبار WhatsApp بنجاح' : 'Message test WhatsApp envoyé');
      } else {
        flashStatus(data.error_message || 'WhatsApp test logged');
      }
    } catch (err) {
      flashError(err instanceof Error ? err.message : 'WhatsApp test request failed');
    }
  };

  // Dashboard KPIs
  const metrics = useMemo(() => {
    const newOrders = orders.filter((o) => o.status === 'New').length;
    const confirmedOrders = orders.filter((o) => o.status === 'Confirmed').length;
    const cancelledOrders = orders.filter((o) => o.status === 'Cancelled').length;
    const totalSales = orders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const totalStockUnits = products.reduce((sum, p) => sum + p.stock_quantity, 0);
    const lowStockProducts = products.filter((p) => p.stock_quantity <= 5);
    return {
      newOrders,
      totalOrders: orders.length,
      confirmedOrders,
      cancelledOrders,
      totalSales,
      totalStockUnits,
      lowStockProducts,
    };
  }, [orders, products]);

  const filteredRates = useMemo(
    () => (showReviewOnly ? deliveryRates.filter((r) => r.needs_review) : deliveryRates),
    [deliveryRates, showReviewOnly]
  );

  if (authLoading) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center text-sm text-[#6B5E53]">
        {lang === 'ar' ? 'جاري التحقق من جلسة الإدارة...' : 'Vérification de la session...'}
      </div>
    );
  }

  // Neon PostgreSQL Admin Login Gate (Email + Password only)
  if (!authToken) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-[#1C1714]">{t.admin.signInTitle}</h1>
            <p className="text-xs sm:text-sm text-[#6B5E53]">{t.admin.signInDesc}</p>
          </div>

          {authError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm space-y-2">
              <p className="leading-relaxed">{authError}</p>
              {authDiagnosticHint && (
                <div
                  dir="ltr"
                  className="text-[11px] font-mono-num text-rose-900/80 bg-white/70 border border-rose-200/80 rounded-lg px-2.5 py-1.5 break-all"
                >
                  {authDiagnosticHint}
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#1C1714]">{t.admin.email}</span>
              <input
                type="email"
                required
                dir="ltr"
                autoComplete="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full h-11 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3.5 text-sm font-mono-num focus:outline-none focus:border-[#8E6345]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-[#1C1714]">{t.admin.password}</span>
              <div className="relative">
                <input
                  type={showLoginPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  dir="ltr"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3.5 pe-10 text-sm focus:outline-none focus:border-[#8E6345]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPw((v) => !v)}
                  aria-label={showLoginPw ? 'Hide' : 'Show'}
                  className="absolute inset-y-0 end-3 flex items-center text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
                >
                  {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                disabled={sendingForgotPassword}
                onClick={() => void handleForgotPassword()}
                className="text-xs font-semibold text-[#8E6345] hover:underline disabled:opacity-50 cursor-pointer"
              >
                {sendingForgotPassword ? t.admin.signingIn : t.admin.forgotPassword}
              </button>
            </div>

            {forgotPasswordMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm">
                {forgotPasswordMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full h-11 rounded-full bg-[#8E6345] hover:bg-[#7A5339] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {authSubmitting ? t.admin.signingIn : t.admin.signInBtn}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: t.admin.tabs.dashboard, icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'products', label: t.admin.tabs.products, icon: <Package className="w-4 h-4" /> },
    { id: 'categories', label: t.admin.tabs.categories, icon: <FolderTree className="w-4 h-4" /> },
    { id: 'orders', label: t.admin.tabs.orders, icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'delivery', label: t.admin.tabs.delivery, icon: <Truck className="w-4 h-4" /> },
    { id: 'settings', label: t.admin.tabs.settings, icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Admin Bar */}
      <div className="bg-white border border-[#E6DDD0] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[#1C1714]">{t.admin.title}</h1>
          <p className="text-xs text-[#6B5E53] font-mono-num" dir="ltr">
            {verifiedEmail} · Neon PostgreSQL
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadOverview}
            className="h-9 px-3 rounded-lg border border-[#E6DDD0] hover:bg-[#FAF6F0] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>{lang === 'ar' ? 'تحديث' : 'Actualiser'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="h-9 px-3 rounded-lg border border-[#E6DDD0] hover:bg-[#FAF6F0] text-xs font-medium cursor-pointer"
          >
            {t.admin.backToStore}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="h-9 px-3 rounded-lg bg-[#15120F] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.admin.signOut}</span>
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Tabs Navigation */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#8E6345] text-white'
                : 'bg-white border border-[#E6DDD0] text-[#1C1714] hover:border-[#8E6345]'
            }`}
          >
            {tab.icon}
            <span className="whitespace-nowrap">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-5 space-y-1">
              <div className="text-xs text-[#6B5E53]">{t.admin.stats.newOrders}</div>
              <div className="font-mono-num text-2xl font-bold text-amber-700">{metrics.newOrders}</div>
            </div>
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-5 space-y-1">
              <div className="text-xs text-[#6B5E53]">{t.admin.stats.totalOrders}</div>
              <div className="font-mono-num text-2xl font-bold text-[#1C1714]">{metrics.totalOrders}</div>
            </div>
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-5 space-y-1">
              <div className="text-xs text-[#6B5E53]">{t.admin.stats.confirmedOrders}</div>
              <div className="font-mono-num text-2xl font-bold text-emerald-700">{metrics.confirmedOrders}</div>
            </div>
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-5 space-y-1">
              <div className="text-xs text-[#6B5E53]">{t.admin.stats.cancelledOrders}</div>
              <div className="font-mono-num text-2xl font-bold text-rose-700">{metrics.cancelledOrders}</div>
            </div>
            <div className="col-span-2 lg:col-span-1 bg-white border border-[#E6DDD0] rounded-2xl p-5 space-y-1">
              <div className="text-xs text-[#6B5E53]">{t.admin.stats.totalSales}</div>
              <div className="font-mono-num text-xl font-bold text-[#8E6345]">
                {formatCurrency(metrics.totalSales, lang)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-[#1C1714]">{t.admin.stats.totalStockUnits}</h2>
              <span className="font-mono-num text-sm font-bold text-[#8E6345]">
                {metrics.totalStockUnits}
              </span>
            </div>
            <div className="divide-y divide-[#EFE6DA]">
              {products.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{lang === 'ar' ? p.name_ar : p.name_fr}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {p.stock_quantity === 0 ? (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
                        {t.admin.stock.statusOut}
                      </span>
                    ) : p.stock_quantity <= 5 ? (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                        {t.admin.stock.statusLow}
                      </span>
                    ) : null}
                    <span
                      className={`font-mono-num font-semibold ${
                        p.stock_quantity === 0
                          ? 'text-rose-700'
                          : p.stock_quantity <= 5
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {p.stock_quantity}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCTS */}
      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-[#1C1714]">{t.admin.tabs.products}</h2>
            <button
              type="button"
              onClick={() =>
                setEditingProduct({
                  category_id: categories[0]?.id || '',
                  slug: `item-${Date.now()}`,
                  name_ar: '',
                  name_fr: '',
                  description_ar: '',
                  description_fr: '',
                  price: 0,
                  is_demo_price: false,
                  stock_quantity: 10,
                  image_url: '',
                  is_published: true,
                  is_featured: false,
                })
              }
              className="h-10 px-4 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إضافة منتج' : 'Ajouter un produit'}</span>
            </button>
          </div>

          {metrics.lowStockProducts.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs sm:text-sm text-amber-950">
                <div className="font-bold">{t.admin.stock.alertTitle}</div>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span className="font-mono-num text-rose-800 font-semibold">
                    {products.filter((p) => p.stock_quantity === 0).length} {t.admin.stock.outOfStockCount}
                  </span>
                  <span className="font-mono-num text-amber-900 font-semibold">
                    {products.filter((p) => p.stock_quantity > 0 && p.stock_quantity <= 5).length}{' '}
                    {t.admin.stock.lowStockCount}
                  </span>
                </div>
              </div>
            </div>
          )}

          {editingProduct && (
            <form
              onSubmit={handleSaveProduct}
              className="bg-white border border-[#8E6345] rounded-2xl p-6 space-y-4"
            >
              <h3 className="font-bold text-[#1C1714]">
                {editingProduct.id
                  ? lang === 'ar'
                    ? 'تعديل المنتج'
                    : 'Modifier le produit'
                  : lang === 'ar'
                  ? 'منتج جديد'
                  : 'Nouveau produit'}
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'الاسم بالعربية' : 'Nom (AR)'} *</span>
                  <input
                    type="text"
                    required
                    value={editingProduct.name_ar || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name_ar: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'الاسم بالفرنسية' : 'Nom (FR)'} *</span>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={editingProduct.name_fr || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name_fr: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'الوصف بالعربية' : 'Description (AR)'}</span>
                  <textarea
                    rows={3}
                    value={editingProduct.description_ar || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, description_ar: e.target.value })}
                    className="w-full rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] p-3 text-sm"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'الوصف بالفرنسية' : 'Description (FR)'}</span>
                  <textarea
                    rows={3}
                    dir="ltr"
                    value={editingProduct.description_fr || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, description_fr: e.target.value })}
                    className="w-full rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] p-3 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'السعر (دج)' : 'Prix (DA)'} *</span>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingProduct.price ?? 0}
                    onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm font-mono-num"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'المخزون' : 'Stock'} *</span>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingProduct.stock_quantity ?? 0}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, stock_quantity: Number(e.target.value) })
                    }
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm font-mono-num"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'التصنيف' : 'Catégorie'}</span>
                  <select
                    value={editingProduct.category_id || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category_id: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'ar' ? c.name_ar : c.name_fr}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Image URL + Direct Supabase Storage File Upload */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'رابط الصورة' : 'URL image'} *</span>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={editingProduct.image_url || ''}
                    onChange={(e) => setEditingProduct({ ...editingProduct, image_url: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                  />
                </label>
                <label className="h-10 px-4 rounded-lg border border-dashed border-[#8E6345] bg-[#FAF6F0] hover:bg-[#F4ECE2] flex items-center justify-center gap-2 text-xs font-semibold text-[#8E6345] cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploadingImage
                      ? lang === 'ar'
                        ? 'جاري الرفع...'
                        : 'Téléversement...'
                      : lang === 'ar'
                      ? 'رفع صورة من الهاتف أو الحاسوب'
                      : 'Importer une image (Téléphone/PC)'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImageUpload(file);
                    }}
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-6 pt-1 text-sm">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.is_published)}
                    onChange={(e) => setEditingProduct({ ...editingProduct, is_published: e.target.checked })}
                  />
                  <span>{lang === 'ar' ? 'منشور في المتجر' : 'Publié'}</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.is_featured)}
                    onChange={(e) => setEditingProduct({ ...editingProduct, is_featured: e.target.checked })}
                  />
                  <span>{lang === 'ar' ? 'الأكثر طلباً' : 'Mis en avant'}</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingProduct.is_demo_price)}
                    onChange={(e) => setEditingProduct({ ...editingProduct, is_demo_price: e.target.checked })}
                  />
                  <span>{lang === 'ar' ? 'سعر تجريبي للعرض' : 'Prix démo'}</span>
                </label>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  className="h-10 px-6 rounded-full bg-[#8E6345] text-white text-sm font-semibold cursor-pointer"
                >
                  {lang === 'ar' ? 'حفظ المنتج' : 'Enregistrer'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="h-10 px-6 rounded-full border border-[#E6DDD0] text-sm font-semibold cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((p) => {
              const draftStr = stockDrafts[p.id] ?? String(p.stock_quantity);
              const draftNum = Math.max(0, Math.floor(Number(draftStr || 0)));
              const stockChanged = draftStr !== String(p.stock_quantity);
              const isOut = p.stock_quantity === 0;
              const isLow = p.stock_quantity > 0 && p.stock_quantity <= 5;
              const isSavingThis = savingStockId === p.id;

              return (
                <div
                  key={p.id}
                  className={`bg-white border rounded-2xl p-4 space-y-3 ${
                    isOut ? 'border-rose-300' : isLow ? 'border-amber-300' : 'border-[#E6DDD0]'
                  }`}
                >
                  <div className="flex gap-3">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#F4ECE2] shrink-0">
                      <SafeImage src={p.image_url} alt={p.name_ar} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="font-bold text-sm text-[#1C1714] line-clamp-2">
                        {lang === 'ar' ? p.name_ar : p.name_fr}
                      </div>
                      <div className="font-mono-num text-sm font-bold text-[#8E6345]">
                        {formatCurrency(p.price, lang)}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-full border font-semibold ${
                            isOut
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : isLow
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          {isOut
                            ? t.admin.stock.statusOut
                            : isLow
                            ? t.admin.stock.statusLow
                            : t.admin.stock.statusOk}
                        </span>
                        <span className="text-[#6B5E53] font-mono-num">
                          {p.is_published
                            ? lang === 'ar'
                              ? 'ظاهر'
                              : 'Visible'
                            : lang === 'ar'
                            ? 'مخفي'
                            : 'Masqué'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Inline Stock Management */}
                  <div className="rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#4B4138]">{t.admin.stock.currentStock}</span>
                      <span
                        className={`font-mono-num font-bold ${
                          isOut ? 'text-rose-700' : isLow ? 'text-amber-800' : 'text-emerald-700'
                        }`}
                      >
                        {p.stock_quantity}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={draftNum <= 0 || isSavingThis}
                        aria-label={t.admin.stock.decreaseAria}
                        onClick={() =>
                          setStockDrafts((prev) => ({
                            ...prev,
                            [p.id]: String(Math.max(0, draftNum - 1)),
                          }))
                        }
                        className="w-8 h-8 rounded-lg border border-[#E6DDD0] bg-white hover:bg-[#EFE6DA] disabled:opacity-40 flex items-center justify-center text-[#1C1714] cursor-pointer shrink-0"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        aria-label={t.admin.stock.currentStock}
                        value={draftStr}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '' || /^\d+$/.test(val)) {
                            setStockDrafts((prev) => ({ ...prev, [p.id]: val }));
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveProductStock(p);
                          }
                        }}
                        className="flex-1 min-w-0 h-8 rounded-lg border border-[#E6DDD0] bg-white px-2 text-center text-xs font-mono-num font-semibold focus:outline-none focus:border-[#8E6345]"
                      />
                      <button
                        type="button"
                        disabled={isSavingThis}
                        aria-label={t.admin.stock.increaseAria}
                        onClick={() =>
                          setStockDrafts((prev) => ({
                            ...prev,
                            [p.id]: String(draftNum + 1),
                          }))
                        }
                        className="w-8 h-8 rounded-lg border border-[#E6DDD0] bg-white hover:bg-[#EFE6DA] disabled:opacity-40 flex items-center justify-center text-[#1C1714] cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={!stockChanged || isSavingThis || draftStr === ''}
                        onClick={() => void handleSaveProductStock(p)}
                        className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0 ${
                          stockChanged && draftStr !== ''
                            ? 'bg-[#8E6345] hover:bg-[#7A5339] text-white cursor-pointer'
                            : 'bg-[#E6DDD0]/60 text-[#6B5E53] cursor-not-allowed'
                        }`}
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{isSavingThis ? t.admin.stock.savingStock : lang === 'ar' ? 'حفظ' : 'OK'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#EFE6DA]">
                    <button
                      type="button"
                      onClick={() => handleToggleProductVisibility(p)}
                      className="text-xs font-medium text-[#6B5E53] hover:text-[#1C1714] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {p.is_published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>
                        {p.is_published
                          ? lang === 'ar'
                            ? 'إخفاء'
                            : 'Masquer'
                          : lang === 'ar'
                          ? 'إظهار'
                          : 'Publier'}
                      </span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingProduct(p)}
                        className="px-3 py-1 rounded-lg bg-[#FAF6F0] hover:bg-[#EFE6DA] text-xs font-semibold text-[#1C1714] cursor-pointer"
                      >
                        {lang === 'ar' ? 'تعديل' : 'Modifier'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        aria-label="Delete"
                        className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: CATEGORIES */}
      {activeTab === 'categories' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <h2 className="text-lg font-bold text-[#1C1714]">{t.admin.tabs.categories}</h2>
            <button
              type="button"
              onClick={() =>
                setEditingCategory({
                  slug: `cat-${Date.now()}`,
                  name_ar: '',
                  name_fr: '',
                  description_ar: '',
                  description_fr: '',
                  image_url: '/assets/aistudio/01-gold-decorative-tray_4d638210.jpg',
                  sort_order: categories.length + 1,
                  is_active: true,
                })
              }
              className="h-10 px-4 rounded-full bg-[#8E6345] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إضافة تصنيف' : 'Ajouter une catégorie'}</span>
            </button>
          </div>

          {editingCategory && (
            <form
              onSubmit={handleSaveCategory}
              className="bg-white border border-[#8E6345] rounded-2xl p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'الاسم بالعربية' : 'Nom (AR)'} *</span>
                  <input
                    type="text"
                    required
                    value={editingCategory.name_ar || ''}
                    onChange={(e) => setEditingCategory({ ...editingCategory, name_ar: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'الاسم بالفرنسية' : 'Nom (FR)'} *</span>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={editingCategory.name_fr || ''}
                    onChange={(e) => setEditingCategory({ ...editingCategory, name_fr: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'الوصف بالعربية' : 'Description (AR)'}</span>
                  <input
                    type="text"
                    value={editingCategory.description_ar || ''}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, description_ar: e.target.value })
                    }
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'الوصف بالفرنسية' : 'Description (FR)'}</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={editingCategory.description_fr || ''}
                    onChange={(e) =>
                      setEditingCategory({ ...editingCategory, description_fr: e.target.value })
                    }
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                  />
                </label>
              </div>
              <div className="flex gap-3">
                <button
                  type="submit"
                  className="h-10 px-6 rounded-full bg-[#8E6345] text-white text-sm font-semibold cursor-pointer"
                >
                  {lang === 'ar' ? 'حفظ' : 'Enregistrer'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="h-10 px-6 rounded-full border border-[#E6DDD0] text-sm font-semibold cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="bg-white border border-[#E6DDD0] rounded-2xl p-4 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[#1C1714]">{cat.name_ar}</div>
                  <div className="text-xs text-[#6B5E53]" dir="ltr">
                    {cat.name_fr}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditingCategory(cat)}
                    className="px-3 py-1.5 rounded-lg bg-[#FAF6F0] text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'ar' ? 'تعديل' : 'Modifier'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    aria-label="Delete"
                    className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ORDERS */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-10 text-center text-sm text-[#6B5E53]">
              {lang === 'ar' ? 'لا توجد طلبات مسجلة بعد.' : 'Aucune commande enregistrée.'}
            </div>
          ) : (
            <>
              {/* Bulk Selection & Action Toolbar */}
              <div className="bg-white border border-[#E6DDD0] rounded-2xl p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#1C1714] cursor-pointer select-none">
                  <input
                    ref={selectAllOrdersRef}
                    type="checkbox"
                    checked={allVisibleOrdersSelected}
                    onChange={toggleSelectAllVisibleOrders}
                    className="w-4 h-4 rounded border-[#CBBAA3] accent-[#8E6345] cursor-pointer"
                  />
                  <span>
                    {t.admin.orders.selectAllVisible}{' '}
                    <span className="font-mono-num text-xs text-[#6B5E53]">({orders.length})</span>
                  </span>
                </label>

                {selectedOrdersList.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg bg-[#FAF6F0] border border-[#E6DDD0] text-xs font-semibold text-[#1C1714] font-mono-num">
                      {selectedOrdersList.length} {t.admin.orders.selectedLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedOrderIds([])}
                      className="h-9 px-3 rounded-lg border border-[#E6DDD0] hover:bg-[#FAF6F0] text-xs font-medium text-[#4B4138] cursor-pointer"
                    >
                      {t.admin.orders.clearSelection}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmState({ mode: 'bulk', orders: selectedOrdersList })}
                      className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {t.admin.orders.deleteSelected} ({selectedOrdersList.length})
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {orders.map((order) => {
                const isSelected = selectedOrderIds.includes(order.id);
                return (
                  <div
                    key={order.id}
                    className={`bg-white border rounded-2xl p-5 space-y-4 transition-colors ${
                      isSelected ? 'border-rose-300 ring-1 ring-rose-200 bg-rose-50/15' : 'border-[#E6DDD0]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EFE6DA]">
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleOrderSelection(order.id)}
                          aria-label={`${t.admin.orders.selectOrderAria} ${order.order_number}`}
                          className="mt-1 w-4 h-4 rounded border-[#CBBAA3] accent-[#8E6345] cursor-pointer shrink-0"
                        />
                        <div className="space-y-0.5">
                          <div className="font-mono-num font-bold text-[#1C1714]" dir="ltr">
                            {order.order_number}
                          </div>
                          <div className="text-xs text-[#6B5E53]">
                            {new Date(order.created_at).toLocaleString(lang === 'ar' ? 'ar-DZ' : 'fr-DZ')}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                            STATUS_LABELS[order.status].badgeClass
                          }`}
                        >
                          {STATUS_LABELS[order.status][lang]}
                        </span>
                        <select
                          value={order.status}
                          onChange={(e) => handleOrderStatusChange(order.id, e.target.value as OrderStatus)}
                          className="h-9 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-2.5 text-xs font-semibold"
                        >
                          {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {STATUS_LABELS[st][lang]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmState({ mode: 'single', order })}
                          aria-label={`${t.admin.orders.deleteOrderAria} ${order.order_number}`}
                          title={t.admin.orders.deleteOrderAria}
                          className="h-9 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.admin.orders.deleteOrder}</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                      <div>
                        <div className="text-xs text-[#6B5E53]">{lang === 'ar' ? 'الزبون' : 'Client'}</div>
                        <div className="font-semibold">
                          {order.customer_first_name} {order.customer_last_name}
                        </div>
                        <div className="font-mono-num text-xs text-[#8E6345]" dir="ltr">
                          {order.customer_phone}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[#6B5E53]">{lang === 'ar' ? 'التوصيل' : 'Livraison'}</div>
                        <div className="font-medium">
                          {order.wilaya_name} — {order.commune}
                        </div>
                        <div className="text-xs text-[#6B5E53]">
                          {order.delivery_method === 'home' ? t.checkout.homeDelivery : t.checkout.officeDelivery}
                          {order.address ? ` (${order.address})` : ''}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-[#6B5E53]">{lang === 'ar' ? 'المبلغ' : 'Montant'}</div>
                        <div className="font-mono-num font-bold text-[#8E6345]">
                          {formatCurrency(order.total_amount, lang)}
                        </div>
                        <div className="text-xs text-[#6B5E53] font-mono-num">
                          WhatsApp: {order.whatsapp_status}
                        </div>
                      </div>
                    </div>

                    {order.items && order.items.length > 0 && (
                      <div className="bg-[#FAF6F0] rounded-xl p-3 space-y-1.5 text-xs">
                        {order.items.map((item) => (
                          <div key={item.id} className="flex justify-between">
                            <span>
                              {lang === 'ar' ? item.product_name_ar : item.product_name_fr} ×{' '}
                              <span className="font-mono-num">{item.quantity}</span>
                            </span>
                            <span className="font-mono-num font-semibold">
                              {formatCurrency(item.line_total, lang)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* TAB 5: DELIVERY MANAGEMENT */}
      {activeTab === 'delivery' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E6DDD0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-[#4B4138]">
              {lang === 'ar'
                ? 'تم استخراج الأسعار بدقة من جدول DHD المرفق. الولايات الناقصة أو بدون سعر مكتب معلمة للمراجعة.'
                : 'Tarifs extraits exactement de la grille DHD. Les wilayas manquantes ou sans tarif bureau sont marquées à vérifier.'}
            </div>
            <button
              type="button"
              onClick={() => setShowReviewOnly((v) => !v)}
              className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                showReviewOnly
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-50 border border-amber-200 text-amber-900'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {lang === 'ar'
                  ? 'عرض الولايات التي تحتاج مراجعة فقط'
                  : 'Afficher uniquement celles à vérifier'}
              </span>
            </button>
          </div>

          <div className="bg-white border border-[#E6DDD0] rounded-2xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAF6F0] border-b border-[#E6DDD0] text-xs text-[#6B5E53]">
                <tr>
                  <th className="py-3 px-4 text-start">#</th>
                  <th className="py-3 px-4 text-start">{lang === 'ar' ? 'الولاية' : 'Wilaya'}</th>
                  <th className="py-3 px-4 text-start">{lang === 'ar' ? 'سعر المنزل' : 'Domicile'}</th>
                  <th className="py-3 px-4 text-start">{lang === 'ar' ? 'سعر المكتب' : 'Bureau'}</th>
                  <th className="py-3 px-4 text-start">{lang === 'ar' ? 'متاح' : 'Actif'}</th>
                  <th className="py-3 px-4 text-start">{lang === 'ar' ? 'حفظ' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE6DA]">
                {filteredRates.map((rate) => {
                  const draft = rateDrafts[rate.wilaya_code] || {
                    home: rate.home_price === null ? '' : String(rate.home_price),
                    office: rate.office_price === null ? '' : String(rate.office_price),
                    active: rate.is_active,
                  };
                  return (
                    <tr key={rate.wilaya_code} className={rate.needs_review ? 'bg-amber-50/40' : ''}>
                      <td className="py-2.5 px-4 font-mono-num font-semibold">
                        {String(rate.wilaya_code).padStart(2, '0')}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#1C1714]">
                          {lang === 'ar' ? rate.wilaya_name_ar : rate.wilaya_name_fr}
                        </div>
                        {rate.needs_review && rate.review_note && (
                          <div className="text-[11px] text-amber-800 mt-0.5">{rate.review_note}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <input
                          type="number"
                          min="0"
                          placeholder="—"
                          value={draft.home}
                          onChange={(e) =>
                            setRateDrafts((prev) => ({
                              ...prev,
                              [rate.wilaya_code]: { ...draft, home: e.target.value },
                            }))
                          }
                          className="w-24 h-8 rounded border border-[#E6DDD0] bg-[#FAF6F0] px-2 text-xs font-mono-num"
                        />
                      </td>
                      <td className="py-2.5 px-4">
                        <input
                          type="number"
                          min="0"
                          placeholder="—"
                          value={draft.office}
                          onChange={(e) =>
                            setRateDrafts((prev) => ({
                              ...prev,
                              [rate.wilaya_code]: { ...draft, office: e.target.value },
                            }))
                          }
                          className="w-24 h-8 rounded border border-[#E6DDD0] bg-[#FAF6F0] px-2 text-xs font-mono-num"
                        />
                      </td>
                      <td className="py-2.5 px-4">
                        <input
                          type="checkbox"
                          checked={draft.active}
                          onChange={(e) =>
                            setRateDrafts((prev) => ({
                              ...prev,
                              [rate.wilaya_code]: { ...draft, active: e.target.checked },
                            }))
                          }
                        />
                      </td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => handleSaveDeliveryRate(rate)}
                          className="h-8 px-3 rounded-lg bg-[#8E6345] hover:bg-[#7A5339] text-white text-xs font-semibold cursor-pointer"
                        >
                          {lang === 'ar' ? 'حفظ' : 'Enregistrer'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: SETTINGS, ADMIN PASSWORD & WHATSAPP LOGS */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {settingsForm && (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-bold text-lg text-[#1C1714]">
                {lang === 'ar' ? 'إعدادات المتجر الأساسية' : 'Paramètres de la boutique'}
              </h2>

              <label className="block space-y-1">
                <span className="text-xs font-medium">{lang === 'ar' ? 'اسم المتجر' : 'Nom de la boutique'}</span>
                <input
                  type="text"
                  value={settingsForm.store_name}
                  onChange={(e) => setSettingsForm({ ...settingsForm, store_name: e.target.value })}
                  className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium">{lang === 'ar' ? 'رقم الهاتف' : 'Téléphone'}</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsForm.phone}
                    onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm font-mono-num"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium">WhatsApp (+213...)</span>
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsForm.whatsapp_number}
                    onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp_number: e.target.value })}
                    className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm font-mono-num"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Instagram URL</span>
                <input
                  type="url"
                  dir="ltr"
                  value={settingsForm.instagram_url}
                  onChange={(e) => setSettingsForm({ ...settingsForm, instagram_url: e.target.value })}
                  className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium">Facebook URL</span>
                <input
                  type="url"
                  dir="ltr"
                  value={settingsForm.facebook_url}
                  onChange={(e) => setSettingsForm({ ...settingsForm, facebook_url: e.target.value })}
                  className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm"
                />
              </label>

              <button
                type="submit"
                className="h-11 px-6 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white text-sm font-semibold cursor-pointer"
              >
                {lang === 'ar' ? 'حفظ الإعدادات' : 'Enregistrer les paramètres'}
              </button>
            </form>
          )}

          {/* Change Admin Password (Supabase Auth verified) */}
          <form
            onSubmit={handleChangeAdminPassword}
            className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-lg text-[#1C1714]">{t.admin.changePassword.title}</h2>
                <p className="text-xs text-[#6B5E53]">{t.admin.changePassword.subtitle}</p>
              </div>
            </div>

            {passwordChangeError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{passwordChangeError}</span>
              </div>
            )}

            {passwordChangeSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{passwordChangeSuccess}</span>
              </div>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#1C1714]">
                {t.admin.changePassword.currentPassword} *
              </span>
              <div className="relative">
                <input
                  type={showCurrentPw ? 'text' : 'password'}
                  required
                  dir="ltr"
                  autoComplete="current-password"
                  value={currentAdminPassword}
                  onChange={(e) => setCurrentAdminPassword(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 pe-10 text-sm focus:outline-none focus:border-[#8E6345]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((v) => !v)}
                  aria-label={showCurrentPw ? 'Hide' : 'Show'}
                  className="absolute inset-y-0 end-2.5 flex items-center text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
                >
                  {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#1C1714]">
                {t.admin.changePassword.newPassword} *
              </span>
              <div className="relative">
                <input
                  type={showNewPw ? 'text' : 'password'}
                  required
                  minLength={8}
                  dir="ltr"
                  autoComplete="new-password"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 pe-10 text-sm focus:outline-none focus:border-[#8E6345]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((v) => !v)}
                  aria-label={showNewPw ? 'Hide' : 'Show'}
                  className="absolute inset-y-0 end-2.5 flex items-center text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
                >
                  {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <span className="block text-[11px] text-[#6B5E53]">{t.admin.changePassword.strengthHint}</span>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#1C1714]">
                {t.admin.changePassword.confirmPassword} *
              </span>
              <div className="relative">
                <input
                  type={showConfirmPw ? 'text' : 'password'}
                  required
                  minLength={8}
                  dir="ltr"
                  autoComplete="new-password"
                  value={confirmAdminPassword}
                  onChange={(e) => setConfirmAdminPassword(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 pe-10 text-sm focus:outline-none focus:border-[#8E6345]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((v) => !v)}
                  aria-label={showConfirmPw ? 'Hide' : 'Show'}
                  className="absolute inset-y-0 end-2.5 flex items-center text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
                >
                  {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={changingPassword}
              className="h-11 px-6 rounded-full bg-[#15120F] hover:bg-[#2A241E] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>
                {changingPassword ? t.admin.changePassword.submittingBtn : t.admin.changePassword.submitBtn}
              </span>
            </button>

            <div className="pt-3 border-t border-[#EFE6DA] space-y-1.5">
              <button
                type="button"
                disabled={sendingAdminResetEmail}
                onClick={() => void handleSendAdminResetEmail()}
                className="text-xs font-semibold text-[#8E6345] hover:underline disabled:opacity-50 cursor-pointer"
              >
                {sendingAdminResetEmail ? t.admin.changePassword.submittingBtn : t.admin.resetPasswordPage.requestEmailBtn}
              </button>
              {adminResetEmailStatus && (
                <div className="text-xs text-emerald-700 font-medium">{adminResetEmailStatus}</div>
              )}
            </div>
          </form>

          {/* Change Admin Email via 6-Digit OTP (Resend + Neon PostgreSQL) */}
          <div className="lg:col-span-2 bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-bold text-lg text-[#1C1714]">{t.admin.changeEmail.title}</h2>
                  <p className="text-xs text-[#6B5E53]">{t.admin.changeEmail.subtitle}</p>
                </div>
              </div>

              {!emailChangeOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setEmailChangeOpen(true);
                    setEmailChangeStep(1);
                    setEmailChangeError(null);
                    setEmailChangeSuccess(null);
                    setEmailChangeOtp('');
                  }}
                  className="h-10 px-5 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  <span>{t.admin.changeEmail.startBtn}</span>
                </button>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#6B5E53]">
                {t.admin.changeEmail.currentEmailLabel}
              </span>
              <span className="text-sm font-mono-num font-bold text-[#1C1714]" dir="ltr">
                {verifiedEmail}
              </span>
            </div>

            {emailChangeSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{emailChangeSuccess}</span>
              </div>
            )}

            {emailChangeError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{emailChangeError}</span>
              </div>
            )}

            {emailChangeOpen && (
              <div className="border-t border-[#EFE6DA] pt-5 space-y-5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`px-3 py-1.5 rounded-lg border font-semibold ${
                      emailChangeStep === 1
                        ? 'bg-[#8E6345] border-[#8E6345] text-white'
                        : 'bg-[#FAF6F0] border-[#E6DDD0] text-[#6B5E53]'
                    }`}
                  >
                    {t.admin.changeEmail.step1Label}
                  </span>
                  <span
                    className={`px-3 py-1.5 rounded-lg border font-semibold ${
                      emailChangeStep === 2
                        ? 'bg-[#8E6345] border-[#8E6345] text-white'
                        : 'bg-[#FAF6F0] border-[#E6DDD0] text-[#6B5E53]'
                    }`}
                  >
                    {t.admin.changeEmail.step2Label}
                  </span>
                </div>

                {emailChangeStep === 1 ? (
                  <form onSubmit={handleRequestEmailChangeOtp} className="space-y-4 max-w-xl">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#1C1714]">
                        {t.admin.changeEmail.newEmailLabel} *
                      </span>
                      <input
                        type="email"
                        required
                        dir="ltr"
                        autoComplete="email"
                        placeholder="new-admin@example.com"
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm font-mono-num focus:outline-none focus:border-[#8E6345]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#1C1714]">
                        {t.admin.changeEmail.currentPasswordLabel} *
                      </span>
                      <div className="relative">
                        <input
                          type={showEmailChangePw ? 'text' : 'password'}
                          required
                          dir="ltr"
                          autoComplete="current-password"
                          value={emailChangePassword}
                          onChange={(e) => setEmailChangePassword(e.target.value)}
                          className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 pe-10 text-sm focus:outline-none focus:border-[#8E6345]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEmailChangePw((v) => !v)}
                          aria-label={showEmailChangePw ? 'Hide' : 'Show'}
                          className="absolute inset-y-0 end-2.5 flex items-center text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
                        >
                          {showEmailChangePw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </label>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={sendingEmailOtp}
                        className="h-11 px-6 rounded-full bg-[#15120F] hover:bg-[#2A241E] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Mail className="w-4 h-4" />
                        <span>
                          {sendingEmailOtp
                            ? t.admin.changeEmail.sendingOtpBtn
                            : t.admin.changeEmail.sendOtpBtn}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={sendingEmailOtp}
                        onClick={() => {
                          setEmailChangeOpen(false);
                          setEmailChangeError(null);
                          setEmailChangePassword('');
                          setEmailChangeOtp('');
                        }}
                        className="h-11 px-5 rounded-full border border-[#E6DDD0] hover:bg-[#FAF6F0] text-sm font-medium text-[#1C1714] cursor-pointer"
                      >
                        {t.admin.changeEmail.cancelBtn}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyEmailChangeOtp} className="space-y-4 max-w-xl">
                    <div className="p-3.5 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] text-xs sm:text-sm text-[#1C1714] space-y-1">
                      <div>
                        {t.admin.changeEmail.otpSentInfoPrefix}{' '}
                        <span className="font-mono-num font-bold text-[#8E6345]" dir="ltr">
                          {newAdminEmail}
                        </span>
                      </div>
                      <div className="text-xs text-[#6B5E53]">{t.admin.changeEmail.otpValidityHint}</div>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-[#1C1714]">
                        {t.admin.changeEmail.otpInputLabel} *
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        required
                        dir="ltr"
                        autoComplete="one-time-code"
                        placeholder="000000"
                        value={emailChangeOtp}
                        onChange={(e) => setEmailChangeOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="w-full h-12 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-4 text-center text-xl font-mono-num font-bold tracking-[0.5em] text-[#1C1714] focus:outline-none focus:border-[#8E6345]"
                      />
                    </label>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="submit"
                        disabled={verifyingEmailOtp || emailChangeOtp.length !== 6}
                        className="h-11 px-6 rounded-full bg-[#8E6345] hover:bg-[#7A5339] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {verifyingEmailOtp
                            ? t.admin.changeEmail.verifyingBtn
                            : t.admin.changeEmail.verifyBtn}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={emailResendCooldown > 0 || sendingEmailOtp || verifyingEmailOtp}
                        onClick={() => void handleResendEmailChangeOtp()}
                        className="h-11 px-5 rounded-full border border-[#E6DDD0] hover:bg-[#FAF6F0] disabled:opacity-55 text-xs sm:text-sm font-semibold text-[#1C1714] cursor-pointer"
                      >
                        {sendingEmailOtp
                          ? t.admin.changeEmail.sendingOtpBtn
                          : emailResendCooldown > 0
                          ? `${t.admin.changeEmail.resendCountdownPrefix} ${emailResendCooldown} ${t.admin.changeEmail.secondsSuffix}`
                          : t.admin.changeEmail.resendBtn}
                      </button>

                      <button
                        type="button"
                        disabled={verifyingEmailOtp || sendingEmailOtp}
                        onClick={() => {
                          setEmailChangeStep(1);
                          setEmailChangeOtp('');
                          setEmailChangeError(null);
                        }}
                        className="h-11 px-4 rounded-full text-xs sm:text-sm font-medium text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
                      >
                        {t.admin.changeEmail.editEmailBtn}
                      </button>

                      <button
                        type="button"
                        disabled={verifyingEmailOtp || sendingEmailOtp}
                        onClick={() => {
                          setEmailChangeOpen(false);
                          setEmailChangeStep(1);
                          setEmailChangeError(null);
                          setEmailChangePassword('');
                          setEmailChangeOtp('');
                        }}
                        className="h-11 px-4 rounded-full text-xs sm:text-sm font-medium text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
                      >
                        {t.admin.changeEmail.cancelBtn}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* WhatsApp Business Cloud API Status & Logs */}
          <div className="lg:col-span-2 bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-lg text-[#1C1714]">
                {lang === 'ar' ? 'سجل إشعارات WhatsApp API' : 'Journal WhatsApp Cloud API'}
              </h2>
              <button
                type="button"
                onClick={handleTestWhatsApp}
                className="h-9 px-4 rounded-full bg-[#15120F] text-white text-xs font-semibold cursor-pointer"
              >
                {lang === 'ar' ? 'اختبار الإرسال' : 'Tester l’envoi'}
              </button>
            </div>

            <div
              className={`p-3 rounded-xl border text-xs leading-relaxed ${
                whatsappConfigured
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {whatsappConfigured
                ? lang === 'ar'
                  ? 'متغيرات WHATSAPP_ACCESS_TOKEN و WHATSAPP_PHONE_NUMBER_ID مفعّلة على الخادم.'
                  : 'WHATSAPP_ACCESS_TOKEN et WHATSAPP_PHONE_NUMBER_ID sont configurés sur le serveur.'
                : lang === 'ar'
                ? 'تنبيه: بيانات WhatsApp Cloud API غير مضافة بعد في أسرار الخادم/Cloudflare Worker. تبقى الطلبات محفوظة ويُسجل سبب عدم الإرسال هنا.'
                : 'Attention : les identifiants WhatsApp Cloud API ne sont pas encore configurés côté serveur/Worker. Les commandes restent enregistrées et les échecs sont journalisés ci-dessous.'}
            </div>

            <div className="divide-y divide-[#EFE6DA] max-h-80 overflow-y-auto">
              {notificationLogs.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#6B5E53]">
                  {lang === 'ar' ? 'لا توجد سجلات إشعارات بعد.' : 'Aucun journal pour le moment.'}
                </div>
              ) : (
                notificationLogs.map((log) => (
                  <div key={log.id} className="py-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num font-bold" dir="ltr">
                        {log.order_number}
                      </span>
                      <span
                        className={`font-semibold ${
                          log.status === 'sent' ? 'text-emerald-700' : 'text-amber-800'
                        }`}
                      >
                        {log.status}
                      </span>
                    </div>
                    {log.error_message && (
                      <div className="text-rose-700 flex items-start gap-1.5">
                        <MessageSquareWarning className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{log.error_message}</span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Order(s) Confirmation Modal */}
      {deleteConfirmState && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => {
            if (!deletingOrders) setDeleteConfirmState(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-orders-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#E6DDD0] rounded-2xl p-6 shadow-xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <h2 id="delete-orders-modal-title" className="font-bold text-lg text-[#1C1714]">
                  {deleteConfirmState.mode === 'single'
                    ? t.admin.orders.confirmSingleTitle
                    : t.admin.orders.confirmBulkTitle}
                </h2>
              </div>
              <button
                type="button"
                disabled={deletingOrders}
                onClick={() => setDeleteConfirmState(null)}
                aria-label={t.admin.orders.cancelBtn}
                className="p-1.5 rounded-lg text-[#6B5E53] hover:bg-[#FAF6F0] disabled:opacity-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-[#4B4138]">
              {deleteConfirmState.mode === 'single' ? (
                <p className="leading-relaxed">
                  {t.admin.orders.confirmSingleDescPrefix}{' '}
                  <span
                    dir="ltr"
                    className="inline-block font-mono-num font-bold text-[#1C1714] bg-[#FAF6F0] border border-[#E6DDD0] px-2 py-0.5 rounded-md"
                  >
                    {deleteConfirmState.order.order_number}
                  </span>
                  {' — '}
                  <span className="font-semibold text-[#1C1714]">
                    {deleteConfirmState.order.customer_first_name}{' '}
                    {deleteConfirmState.order.customer_last_name}
                  </span>
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="leading-relaxed">
                    {t.admin.orders.confirmBulkDescPrefix}{' '}
                    <span className="font-mono-num font-bold text-rose-700">
                      {deleteConfirmState.orders.length}
                    </span>{' '}
                    {t.admin.orders.confirmBulkDescSuffix}
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0]">
                    {deleteConfirmState.orders.map((ord) => (
                      <span
                        key={ord.id}
                        dir="ltr"
                        className="font-mono-num text-[11px] font-semibold text-[#1C1714] bg-white border border-[#E6DDD0] px-2 py-0.5 rounded"
                      >
                        {ord.order_number}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs leading-relaxed flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
                <span>{t.admin.orders.irreversibleWarning}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={deletingOrders}
                onClick={() => setDeleteConfirmState(null)}
                className="h-10 px-5 rounded-full border border-[#E6DDD0] hover:bg-[#FAF6F0] text-sm font-semibold text-[#1C1714] disabled:opacity-50 cursor-pointer"
              >
                {t.admin.orders.cancelBtn}
              </button>
              <button
                type="button"
                disabled={deletingOrders}
                onClick={() => void handleConfirmDeleteOrders()}
                className="h-10 px-5 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>
                  {deletingOrders ? t.admin.orders.deletingBtn : t.admin.orders.confirmDeleteBtn}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
