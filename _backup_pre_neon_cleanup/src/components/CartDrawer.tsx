import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { formatCurrency } from '../i18n/translations';
import { SafeImage } from './SafeImage';
import { LUXURY_EASE } from './MotionPrimitives';

export function CartDrawer() {
  const { lang, dir, t } = useLanguage();
  const {
    cart,
    products,
    cartSubtotal,
    isCartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
    navigate,
  } = useStore();

  const detailedItems = cart
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      return product ? { ...item, product } : null;
    })
    .filter(Boolean) as { productId: string; quantity: number; product: (typeof products)[number] }[];

  const slideOffset = dir === 'rtl' ? '-100%' : '100%';

  return (
    <AnimatePresence>
      {isCartDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" dir={dir}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setCartDrawerOpen(false)}
          />
          <motion.aside
            initial={{ x: slideOffset }}
            animate={{ x: 0 }}
            exit={{ x: slideOffset }}
            transition={{ duration: 0.34, ease: LUXURY_EASE }}
            className="relative z-10 w-full max-w-md bg-[#FAF6F0] h-full shadow-2xl flex flex-col border-s border-[#E6DDD0]"
            aria-label={t.cart.title}
          >
            <div className="px-5 py-4 bg-[#15120F] text-[#FAF6F0] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-[#C89D72]" />
                <h2 className="text-base font-bold">{t.cart.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {detailedItems.length === 0 ? (
                <div className="py-16 text-center space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-full bg-[#EFE6DA] text-[#8E6345] flex items-center justify-center">
                    <ShoppingBag className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-[#1C1714]">{t.cart.emptyTitle}</p>
                    <p className="text-sm text-[#6B5E53]">{t.cart.emptyDesc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/products');
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#8E6345] text-white text-sm font-semibold hover:bg-[#7A5339] transition-colors cursor-pointer"
                  >
                    {t.cart.browseStore}
                  </button>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {detailedItems.map(({ product, quantity }) => {
                    const title = lang === 'ar' ? product.name_ar : product.name_fr;
                    return (
                      <motion.div
                        key={product.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: dir === 'rtl' ? -24 : 24 }}
                        transition={{ duration: 0.22, ease: LUXURY_EASE }}
                        className="bg-white rounded-xl border border-[#E6DDD0] p-3 flex gap-3 items-center"
                      >
                        <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F4ECE2] shrink-0">
                          <SafeImage src={product.image_url} alt={title} className="w-full h-full object-cover" />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setCartDrawerOpen(false);
                              navigate(`/product/${product.slug}`);
                            }}
                            className="text-sm font-semibold text-[#1C1714] hover:text-[#8E6345] line-clamp-1 text-start cursor-pointer"
                          >
                            {title}
                          </button>
                          <div className="text-xs font-mono-num font-bold text-[#8E6345]">
                            {formatCurrency(product.price, lang)}
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <div className="inline-flex items-center border border-[#E6DDD0] rounded-lg bg-[#FAF6F0]">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(product.id, quantity - 1)}
                                aria-label="-"
                                className="w-7 h-7 flex items-center justify-center text-[#1C1714] hover:bg-[#EFE6DA] rounded-s-lg cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-8 text-center text-xs font-mono-num font-semibold tabular-nums">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(product.id, quantity + 1)}
                                disabled={quantity >= product.stock_quantity}
                                aria-label="+"
                                className="w-7 h-7 flex items-center justify-center text-[#1C1714] hover:bg-[#EFE6DA] rounded-e-lg disabled:opacity-40 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeFromCart(product.id)}
                              aria-label={t.cart.remove}
                              className="text-rose-700 hover:text-rose-900 p-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              )}
            </div>

            {detailedItems.length > 0 && (
              <div className="p-5 bg-white border-t border-[#E6DDD0] space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6B5E53]">{t.cart.subtotal}</span>
                  <span className="font-mono-num text-base font-bold text-[#1C1714] tabular-nums">
                    {formatCurrency(cartSubtotal, lang)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/cart');
                    }}
                    className="h-11 rounded-full border border-[#8E6345] text-[#8E6345] hover:bg-[#FAF6F0] text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {t.cart.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('/checkout');
                    }}
                    className="btn-cta-shimmer h-11 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <span>{t.cart.proceedCheckout}</span>
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
