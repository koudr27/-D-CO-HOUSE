import React, { useMemo, useState } from 'react';
import { Building2, CheckCircle2, Home, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { formatCurrency } from '../i18n/translations';
import type { DeliveryMethod } from '../types/store';
import { isSupabaseClientConfigured, supabase } from '../lib/supabase';

function isValidAlgerianPhone(raw: string): boolean {
  const digits = raw.replace(/[^0-9]/g, '');
  const normalized = digits.startsWith('213') ? '0' + digits.slice(3) : digits;
  return /^0[567][0-9]{8}$/.test(normalized) || /^0[234][0-9]{7}$/.test(normalized);
}

export function CheckoutPage() {
  const { lang, t } = useLanguage();
  const { cart, products, deliveryRates, cartSubtotal, clearCart, refreshStore, navigate } = useStore();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [wilayaCode, setWilayaCode] = useState<string>('');
  const [commune, setCommune] = useState('');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('home');
  const [address, setAddress] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ord-${Date.now()}`
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    order_number: string;
    total_amount: number;
    delivery_fee: number;
    subtotal: number;
    wilaya_name: string;
  } | null>(null);

  const detailedItems = useMemo(
    () =>
      cart
        .map((c) => {
          const p = products.find((prod) => prod.id === c.productId);
          return p ? { ...c, product: p } : null;
        })
        .filter(Boolean) as { productId: string; quantity: number; product: (typeof products)[number] }[],
    [cart, products]
  );

  const selectedRate = useMemo(() => {
    const code = Number(wilayaCode);
    return deliveryRates.find((r) => r.wilaya_code === code) || null;
  }, [deliveryRates, wilayaCode]);

  const homeAvailable = selectedRate ? selectedRate.home_price !== null : true;
  const officeAvailable = selectedRate ? selectedRate.office_price !== null : true;

  const deliveryFee = useMemo(() => {
    if (!selectedRate) return null;
    return deliveryMethod === 'home' ? selectedRate.home_price : selectedRate.office_price;
  }, [selectedRate, deliveryMethod]);

  const totalAmount = cartSubtotal + (deliveryFee ?? 0);

  const handleWilayaChange = (nextCode: string) => {
    setWilayaCode(nextCode);
    const rate = deliveryRates.find((r) => r.wilaya_code === Number(nextCode));
    if (rate) {
      if (deliveryMethod === 'office' && rate.office_price === null && rate.home_price !== null) {
        setDeliveryMethod('home');
      } else if (deliveryMethod === 'home' && rate.home_price === null && rate.office_price !== null) {
        setDeliveryMethod('office');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    if (detailedItems.length === 0) {
      setErrorMsg(t.checkout.errors.emptyCart);
      return;
    }
    if (!firstName.trim() || !lastName.trim() || !wilayaCode || !commune.trim()) {
      setErrorMsg(t.checkout.errors.requiredFields);
      return;
    }
    if (!isValidAlgerianPhone(phone)) {
      setErrorMsg(t.checkout.errors.invalidPhone);
      return;
    }
    if (deliveryMethod === 'home' && address.trim().length < 3) {
      setErrorMsg(t.checkout.errors.addressRequired);
      return;
    }
    if (deliveryFee === null) {
      setErrorMsg(t.checkout.errors.deliveryUnavailable);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        idempotencyKey,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        wilayaCode: Number(wilayaCode),
        commune: commune.trim(),
        deliveryMethod,
        address: deliveryMethod === 'home' ? address.trim() : '',
        items: detailedItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      };

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const contentType = res.headers.get('content-type') || '';
      if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
        if (isSupabaseClientConfigured && supabase) {
          const digits = payload.phone.replace(/[^0-9]/g, '');
          const cleanPhone = digits.startsWith('213') ? '0' + digits.slice(3) : digits;
          const { data: rpcData, error: rpcError } = await supabase.rpc('create_order_atomic', {
            p_idempotency_key: payload.idempotencyKey || null,
            p_first_name: payload.firstName,
            p_last_name: payload.lastName,
            p_phone: cleanPhone,
            p_wilaya_code: payload.wilayaCode,
            p_commune: payload.commune,
            p_delivery_method: payload.deliveryMethod,
            p_address: payload.deliveryMethod === 'home' ? payload.address : null,
            p_items: payload.items,
          });
          if (rpcError || !rpcData) {
            setErrorMsg(rpcError?.message || t.checkout.errors.submitFailed);
            return;
          }
          setConfirmedOrder(rpcData);
          clearCart();
          setIdempotencyKey(`ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
          await refreshStore();
          return;
        }
        setErrorMsg(t.checkout.errors.submitFailed);
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || t.checkout.errors.submitFailed);
        return;
      }

      setConfirmedOrder(data);
      clearCart();
      setIdempotencyKey(`ord-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
      await refreshStore();
    } catch {
      setErrorMsg(t.checkout.errors.submitFailed);
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-14">
        <div className="bg-white border border-[#E6DDD0] rounded-2xl p-8 text-center space-y-5 shadow-sm">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#1C1714]">{t.checkout.successTitle}</h1>
          <p className="text-sm sm:text-base text-[#4B4138] leading-relaxed">
            {t.checkout.successMessage}
          </p>

          <div className="bg-[#FAF6F0] border border-[#E6DDD0] rounded-xl p-4 space-y-2">
            <div className="text-xs text-[#6B5E53]">{t.checkout.orderNumberLabel}</div>
            <div className="font-mono-num text-xl font-bold text-[#8E6345]" dir="ltr">
              {confirmedOrder.order_number}
            </div>
            <div className="text-xs text-[#6B5E53]">{t.checkout.keepOrderNumber}</div>
          </div>

          <div className="text-sm text-[#1C1714] flex items-center justify-between border-t border-[#EFE6DA] pt-4">
            <span>{t.checkout.totalAmount}</span>
            <span className="font-mono-num font-bold text-[#8E6345]">
              {formatCurrency(Number(confirmedOrder.total_amount), lang)}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="flex-1 h-11 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white text-sm font-semibold cursor-pointer"
            >
              {t.cart.continueShopping}
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="flex-1 h-11 rounded-full border border-[#E6DDD0] hover:border-[#8E6345] text-[#1C1714] text-sm font-semibold cursor-pointer"
            >
              {t.nav.contact}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (detailedItems.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <p className="text-lg font-semibold text-[#1C1714]">{t.cart.emptyTitle}</p>
        <button
          type="button"
          onClick={() => navigate('/products')}
          className="px-6 py-3 rounded-full bg-[#8E6345] text-white text-sm font-semibold cursor-pointer"
        >
          {t.cart.browseStore}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714]">{t.checkout.title}</h1>
        <p className="text-sm text-[#6B5E53]">{t.checkout.subtitle}</p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Customer & Delivery Form */}
        <div className="lg:col-span-7 bg-white border border-[#E6DDD0] rounded-2xl p-6 sm:p-8 space-y-6">
          <h2 className="text-lg font-bold text-[#1C1714]">{t.checkout.customerInfo}</h2>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-sm font-medium text-[#1C1714]">{t.checkout.firstName} *</span>
              <input
                type="text"
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full h-11 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3.5 text-sm focus:outline-none focus:border-[#8E6345]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-sm font-medium text-[#1C1714]">{t.checkout.lastName} *</span>
              <input
                type="text"
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full h-11 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3.5 text-sm focus:outline-none focus:border-[#8E6345]"
              />
            </label>
          </div>

          <label className="space-y-1.5 block">
            <span className="text-sm font-medium text-[#1C1714]">{t.checkout.phone} *</span>
            <input
              type="tel"
              required
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t.checkout.phoneHint}
              className="w-full h-11 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3.5 text-sm font-mono-num focus:outline-none focus:border-[#8E6345]"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 block">
              <span className="text-sm font-medium text-[#1C1714]">{t.checkout.wilaya} *</span>
              <select
                required
                value={wilayaCode}
                onChange={(e) => handleWilayaChange(e.target.value)}
                className="w-full h-11 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm focus:outline-none focus:border-[#8E6345]"
              >
                <option value="">{t.checkout.selectWilaya}</option>
                {deliveryRates.map((rate) => (
                  <option key={rate.wilaya_code} value={rate.wilaya_code}>
                    {String(rate.wilaya_code).padStart(2, '0')} - {lang === 'ar' ? rate.wilaya_name_ar : rate.wilaya_name_fr}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 block">
              <span className="text-sm font-medium text-[#1C1714]">{t.checkout.commune} *</span>
              <input
                type="text"
                required
                value={commune}
                onChange={(e) => setCommune(e.target.value)}
                className="w-full h-11 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3.5 text-sm focus:outline-none focus:border-[#8E6345]"
              />
            </label>
          </div>

          {/* Delivery Method Selector */}
          <div className="space-y-2.5">
            <span className="text-sm font-medium text-[#1C1714] block">{t.checkout.deliveryMethod} *</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!homeAvailable}
                onClick={() => setDeliveryMethod('home')}
                className={`p-3.5 rounded-xl border text-start transition-colors flex items-start gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  deliveryMethod === 'home'
                    ? 'border-[#8E6345] bg-[#FAF6F0]'
                    : 'border-[#E6DDD0] bg-white hover:border-[#C5B29E]'
                }`}
              >
                <Home className="w-5 h-5 text-[#8E6345] mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-[#1C1714]">{t.checkout.homeDelivery}</div>
                  <div className="text-xs font-mono-num text-[#8E6345]">
                    {selectedRate
                      ? selectedRate.home_price !== null
                        ? formatCurrency(selectedRate.home_price, lang)
                        : t.checkout.officeUnavailable
                      : '—'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={!officeAvailable}
                onClick={() => setDeliveryMethod('office')}
                className={`p-3.5 rounded-xl border text-start transition-colors flex items-start gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  deliveryMethod === 'office'
                    ? 'border-[#8E6345] bg-[#FAF6F0]'
                    : 'border-[#E6DDD0] bg-white hover:border-[#C5B29E]'
                }`}
              >
                <Building2 className="w-5 h-5 text-[#8E6345] mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="text-sm font-semibold text-[#1C1714]">{t.checkout.officeDelivery}</div>
                  <div className="text-xs font-mono-num text-[#8E6345]">
                    {selectedRate
                      ? selectedRate.office_price !== null
                        ? formatCurrency(selectedRate.office_price, lang)
                        : t.checkout.officeUnavailable
                      : '—'}
                  </div>
                </div>
              </button>
            </div>
          </div>

          {deliveryMethod === 'home' && (
            <label className="space-y-1.5 block">
              <span className="text-sm font-medium text-[#1C1714]">{t.checkout.address} *</span>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t.checkout.addressPlaceholder}
                className="w-full h-11 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3.5 text-sm focus:outline-none focus:border-[#8E6345]"
              />
            </label>
          )}
        </div>

        {/* Order Summary */}
        <div className="lg:col-span-5 bg-white border border-[#E6DDD0] rounded-2xl p-6 sm:p-8 space-y-5">
          <h2 className="text-lg font-bold text-[#1C1714]">{t.checkout.orderSummary}</h2>

          <div className="divide-y divide-[#EFE6DA]">
            {detailedItems.map(({ product, quantity }) => (
              <div key={product.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-[#1C1714] truncate">
                    {lang === 'ar' ? product.name_ar : product.name_fr}
                  </div>
                  <div className="text-xs text-[#6B5E53] font-mono-num">
                    {quantity} × {formatCurrency(product.price, lang)}
                  </div>
                </div>
                <div className="font-mono-num font-semibold text-[#1C1714] shrink-0">
                  {formatCurrency(product.price * quantity, lang)}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[#E6DDD0] text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[#6B5E53]">{t.checkout.productsSubtotal}</span>
              <span className="font-mono-num font-semibold">{formatCurrency(cartSubtotal, lang)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6B5E53]">{t.checkout.deliveryCost}</span>
              <span className="font-mono-num font-semibold">
                {deliveryFee !== null ? formatCurrency(deliveryFee, lang) : t.checkout.selectWilayaForFee}
              </span>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-[#E6DDD0] text-base font-bold">
              <span>{t.checkout.totalAmount}</span>
              <span className="font-mono-num text-xl text-[#8E6345]">
                {formatCurrency(totalAmount, lang)}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] flex items-center gap-2.5 text-xs font-medium text-[#4B4138]">
            <ShieldCheck className="w-4 h-4 text-[#8E6345] shrink-0" />
            <span>{t.checkout.paymentMethodLabel}</span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-full bg-[#8E6345] hover:bg-[#7A5339] disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            {submitting ? t.checkout.submitting : t.checkout.submitOrder}
          </button>
        </div>
      </form>
    </div>
  );
}
