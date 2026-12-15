import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Minus, Plus, ShoppingBag, Truck } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { formatCurrency } from '../i18n/translations';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { LUXURY_EASE, StaggerGrid, StaggerItem } from '../components/MotionPrimitives';

export function ProductDetailPage({ slug }: { slug: string }) {
  const { lang, dir, t } = useLanguage();
  const { products, categories, addToCart, navigate, setCartDrawerOpen } = useStore();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const product = products.find((p) => p.slug === slug);
  const BackArrow = dir === 'rtl' ? ArrowRight : ArrowLeft;

  if (!product) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <p className="text-lg font-semibold text-[#1C1714]">{t.product.noProducts}</p>
        <button
          type="button"
          onClick={() => navigate('/products')}
          className="px-6 py-2.5 rounded-full bg-[#8E6345] text-white text-sm font-semibold cursor-pointer"
        >
          {t.product.backToProducts}
        </button>
      </div>
    );
  }

  const category = categories.find((c) => c.id === product.category_id);
  const name = lang === 'ar' ? product.name_ar : product.name_fr;
  const description = lang === 'ar' ? product.description_ar : product.description_fr;
  const catName = category ? (lang === 'ar' ? category.name_ar : category.name_fr) : '';
  const outOfStock = product.stock_quantity <= 0;
  const related = products.filter((p) => p.id !== product.id).slice(0, 3);

  const handleAddToCart = () => {
    const res = addToCart(product.id, qty);
    if (res.ok) {
      setAdded(true);
      setCartDrawerOpen(true);
      setTimeout(() => setAdded(false), 1800);
    }
  };

  const handleBuyNow = () => {
    addToCart(product.id, qty);
    navigate('/checkout');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-12">
      <button
        type="button"
        onClick={() => navigate('/products')}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
      >
        <BackArrow className="w-4 h-4" />
        <span>{t.product.backToProducts}</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-start">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, ease: LUXURY_EASE }}
          className="group bg-white border border-[#E6DDD0] rounded-2xl overflow-hidden aspect-[4/3] card-sheen"
        >
          <SafeImage
            src={product.image_url}
            alt={name}
            className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            eager
          />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: LUXURY_EASE }}
          className="bg-white border border-[#E6DDD0] rounded-2xl p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-2">
            {catName && (
              <button
                type="button"
                onClick={() => category && navigate(`/category/${category.slug}`, { scrollTop: false })}
                className="text-xs font-semibold text-[#8E6345] hover:underline cursor-pointer"
              >
                {catName}
              </button>
            )}
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714] leading-snug">
              {name}
            </h1>
          </div>

          <div className="flex flex-wrap items-baseline gap-3 pb-4 border-b border-[#EFE6DA]">
            <span className="font-mono-num text-2xl font-bold text-[#8E6345]">
              {formatCurrency(product.price, lang)}
            </span>
            {product.is_demo_price && (
              <span className="text-xs font-medium text-[#6B5E53]">
                · {t.product.demoPriceNotice}
              </span>
            )}
          </div>

          <p className="text-sm sm:text-base text-[#4B4138] leading-relaxed">{description}</p>

          <div className="text-sm font-medium">
            {outOfStock ? (
              <span className="text-rose-700">{t.product.outOfStock}</span>
            ) : (
              <span className="text-emerald-700">
                {t.product.inStock} · <span className="font-mono-num">{product.stock_quantity}</span> {t.product.unitsLeft}
              </span>
            )}
          </div>

          {!outOfStock && (
            <div className="space-y-4 pt-2">
              <div className="flex items-center gap-4">
                <span className="text-sm font-medium text-[#1C1714]">{t.product.quantity}</span>
                <div className="inline-flex items-center border border-[#E6DDD0] rounded-lg bg-[#FAF6F0]">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="-"
                    className="w-10 h-10 flex items-center justify-center hover:bg-[#EFE6DA] rounded-s-lg cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-12 text-center font-mono-num font-semibold text-sm">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(product.stock_quantity, q + 1))}
                    aria-label="+"
                    className="w-10 h-10 flex items-center justify-center hover:bg-[#EFE6DA] rounded-e-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleAddToCart}
                  className="h-12 rounded-full border-2 border-[#8E6345] text-[#8E6345] hover:bg-[#FAF6F0] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {added ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
                  <span>{added ? t.product.addedToCart : t.product.addToCart}</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleBuyNow}
                  className="btn-cta-shimmer h-12 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{t.product.buyNow}</span>
                </motion.button>
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#EFE6DA] flex items-center gap-3 text-xs sm:text-sm text-[#6B5E53]">
            <Truck className="w-4 h-4 text-[#8E6345] shrink-0" />
            <span>{t.checkout.subtitle}</span>
          </div>
        </motion.div>
      </div>

      {related.length > 0 && (
        <section className="space-y-5 pt-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1C1714]">
            {t.product.relatedTitle}
          </h2>
          <StaggerGrid className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {related.map((item) => (
              <StaggerItem key={item.id}>
                <ProductCard product={item} />
              </StaggerItem>
            ))}
          </StaggerGrid>
        </section>
      )}
    </div>
  );
}
