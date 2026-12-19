import { Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { formatCurrency } from '../i18n/translations';
import { SafeImage } from '../components/SafeImage';

export function CartPage() {
  const { lang, t } = useLanguage();
  const { cart, products, cartSubtotal, updateCartQuantity, removeFromCart, navigate } = useStore();

  const detailed = cart
    .map((c) => {
      const product = products.find((p) => p.id === c.productId);
      return product ? { ...c, product } : null;
    })
    .filter(Boolean) as { productId: string; quantity: number; product: (typeof products)[number] }[];

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714]">{t.cart.title}</h1>

      {detailed.length === 0 ? (
        <div className="bg-white border border-[#E6DDD0] rounded-2xl p-12 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-[#1C1714]">{t.cart.emptyTitle}</h2>
          <p className="text-sm text-[#6B5E53] max-w-md mx-auto">{t.cart.emptyDesc}</p>
          <button
            type="button"
            onClick={() => navigate('/products')}
            className="px-6 py-3 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {t.cart.browseStore}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 space-y-3">
            {detailed.map(({ product, quantity }) => {
              const title = lang === 'ar' ? product.name_ar : product.name_fr;
              return (
                <div
                  key={product.id}
                  className="bg-white border border-[#E6DDD0] rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4"
                >
                  <div className="w-24 h-20 rounded-xl overflow-hidden bg-[#F4ECE2] shrink-0">
                    <SafeImage src={product.image_url} alt={title} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${product.slug}`)}
                      className="text-base font-semibold text-[#1C1714] hover:text-[#8E6345] text-start cursor-pointer"
                    >
                      {title}
                    </button>
                    <div className="text-sm font-mono-num text-[#6B5E53]">
                      {formatCurrency(product.price, lang)}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
                    <div className="inline-flex items-center border border-[#E6DDD0] rounded-lg bg-[#FAF6F0]">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(product.id, quantity - 1)}
                        aria-label="-"
                        className="w-9 h-9 flex items-center justify-center hover:bg-[#EFE6DA] rounded-s-lg cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-10 text-center font-mono-num text-sm font-semibold">{quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(product.id, quantity + 1)}
                        disabled={quantity >= product.stock_quantity}
                        aria-label="+"
                        className="w-9 h-9 flex items-center justify-center hover:bg-[#EFE6DA] rounded-e-lg disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="font-mono-num font-bold text-[#1C1714] min-w-[90px] text-end">
                      {formatCurrency(product.price * quantity, lang)}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(product.id)}
                      aria-label={t.cart.remove}
                      className="p-2 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#1C1714]">{t.checkout.orderSummary}</h2>
            <div className="flex items-center justify-between text-sm pt-2 border-t border-[#EFE6DA]">
              <span className="text-[#6B5E53]">{t.cart.subtotal}</span>
              <span className="font-mono-num text-lg font-bold text-[#8E6345]">
                {formatCurrency(cartSubtotal, lang)}
              </span>
            </div>
            <p className="text-xs text-[#6B5E53]">{t.checkout.paymentMethodLabel}</p>
            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="w-full h-12 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white font-semibold text-sm transition-colors cursor-pointer"
            >
              {t.cart.proceedCheckout}
            </button>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="w-full h-10 rounded-full border border-[#E6DDD0] hover:border-[#8E6345] text-[#1C1714] text-sm font-medium transition-colors cursor-pointer"
            >
              {t.cart.continueShopping}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
