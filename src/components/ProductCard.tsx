import { useState } from 'react';
import { Check, ShoppingBag } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { formatCurrency } from '../i18n/translations';
import type { Product } from '../types/store';
import { SafeImage } from './SafeImage';
import { LUXURY_EASE } from './MotionPrimitives';

export function ProductCard({ product }: { product: Product }) {
  const { lang, t } = useLanguage();
  const { categories, addToCart, navigate, setCartDrawerOpen } = useStore();
  const [feedback, setFeedback] = useState<'idle' | 'added' | 'limit'>('idle');

  const category = categories.find((c) => c.id === product.category_id);
  const name = lang === 'ar' ? product.name_ar : product.name_fr;
  const catName = category ? (lang === 'ar' ? category.name_ar : category.name_fr) : '';
  const outOfStock = product.stock_quantity <= 0;

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = addToCart(product.id, 1);
    if (res.ok) {
      setFeedback('added');
      setCartDrawerOpen(true);
      setTimeout(() => setFeedback('idle'), 1600);
    } else if (res.reason === 'limit') {
      setFeedback('limit');
      setTimeout(() => setFeedback('idle'), 2000);
    }
  };

  return (
    <motion.article
      onClick={() => navigate(`/product/${product.slug}`)}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.24, ease: LUXURY_EASE }}
      className="group bg-white rounded-2xl border border-[#E6DDD0] overflow-hidden flex flex-col justify-between transition-shadow duration-300 hover:shadow-[0_18px_36px_-14px_rgba(28,23,20,0.16)] cursor-pointer"
    >
      <div>
        <div className="relative aspect-[4/3] bg-[#F4ECE2] overflow-hidden card-sheen">
          <SafeImage
            src={product.image_url}
            alt={name}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
          />
          {outOfStock && (
            <div className="absolute inset-0 bg-black/45 flex items-center justify-center z-10">
              <span className="px-3 py-1 rounded-md bg-[#15120F]/90 text-[#FAF6F0] text-xs font-semibold">
                {t.product.outOfStock}
              </span>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-2">
          {catName && (
            <div className="text-xs text-[#8E6345] font-medium truncate">
              {catName}
            </div>
          )}
          <h3 className="text-base font-semibold text-[#1C1714] leading-snug line-clamp-2 min-h-[2.75rem] transition-colors group-hover:text-[#7A5339]">
            {name}
          </h3>
          <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
            <span className="font-mono-num text-base font-bold text-[#8E6345]">
              {formatCurrency(product.price, lang)}
            </span>
            {product.is_demo_price && (
              <span className="text-[11px] text-[#6B5E53]">
                {t.product.demoPriceNotice}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-1">
        <motion.button
          type="button"
          disabled={outOfStock}
          onClick={handleAdd}
          whileTap={outOfStock ? undefined : { scale: 0.96 }}
          className={`w-full h-10 rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            feedback === 'added'
              ? 'bg-emerald-700 text-white'
              : 'bg-[#8E6345] hover:bg-[#7A5339] text-white shadow-sm hover:shadow'
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {feedback === 'added' ? (
              <motion.span
                key="added"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="inline-flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>{t.product.addedToCart}</span>
              </motion.span>
            ) : feedback === 'limit' ? (
              <motion.span
                key="limit"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="text-xs"
              >
                {t.cart.stockLimitReached}
              </motion.span>
            ) : (
              <motion.span
                key="idle"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="inline-flex items-center gap-2"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{outOfStock ? t.product.outOfStock : t.product.addToCart}</span>
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
    </motion.article>
  );
}
