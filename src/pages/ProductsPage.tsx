import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { ProductCard } from '../components/ProductCard';
import { LUXURY_EASE } from '../components/MotionPrimitives';
import { scheduleSmoothScrollToElement } from '../utils/smoothScroll';

interface ProductsPageProps {
  categorySlug?: string;
}

export function ProductsPage({ categorySlug }: ProductsPageProps) {
  const { lang, t } = useLanguage();
  const { categories, products, currentPath, navigate } = useStore();

  const urlParams = new URLSearchParams(currentPath.split('?')[1] || '');
  const initialQuery = urlParams.get('q') || '';

  const [search, setSearch] = useState(initialQuery);
  const [availability, setAvailability] = useState<'all' | 'in_stock' | 'out_of_stock'>('all');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'price_desc'>('default');

  const [scrollTick, setScrollTick] = useState(0);

  const activeCategory = useMemo(
    () => categories.find((c) => c.slug === categorySlug),
    [categories, categorySlug]
  );

  useEffect(() => {
    if (!categorySlug && scrollTick === 0) return;
    scheduleSmoothScrollToElement('category-products-section');
  }, [categorySlug, scrollTick]);

  const filtered = useMemo(() => {
    let list = [...products];
    if (activeCategory) {
      list = list.filter((p) => p.category_id === activeCategory.id);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name_ar.toLowerCase().includes(q) ||
          p.name_fr.toLowerCase().includes(q) ||
          p.description_ar.toLowerCase().includes(q) ||
          p.description_fr.toLowerCase().includes(q)
      );
    }
    if (availability === 'in_stock') {
      list = list.filter((p) => p.stock_quantity > 0);
    } else if (availability === 'out_of_stock') {
      list = list.filter((p) => p.stock_quantity <= 0);
    }
    const maxNum = Number(maxPrice);
    if (maxPrice !== '' && Number.isFinite(maxNum) && maxNum >= 0) {
      list = list.filter((p) => p.price <= maxNum);
    }
    if (sortBy === 'price_asc') {
      list.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price_desc') {
      list.sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, activeCategory, search, availability, maxPrice, sortBy]);

  const pageTitle = activeCategory
    ? lang === 'ar'
      ? activeCategory.name_ar
      : activeCategory.name_fr
    : t.home.allProductsTitle;

  const pageSubtitle = activeCategory
    ? lang === 'ar'
      ? activeCategory.description_ar
      : activeCategory.description_fr
    : t.home.categoriesSubtitle;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7">
      <div className="space-y-2">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714]">{pageTitle}</h1>
        <p className="text-sm text-[#6B5E53]">{pageSubtitle}</p>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            navigate('/products', { scrollTop: false });
            setScrollTick((n) => n + 1);
          }}
          className={`px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
            !activeCategory
              ? 'bg-[#15120F] text-white'
              : 'bg-white border border-[#E6DDD0] text-[#1C1714] hover:border-[#8E6345]'
          }`}
        >
          {t.filters.allCategories}
        </button>
        {categories.map((cat) => {
          const isSelected = activeCategory?.id === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                if (!isSelected) {
                  navigate(`/category/${cat.slug}`, { scrollTop: false });
                }
                setScrollTick((n) => n + 1);
              }}
              className={`px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#8E6345] text-white'
                  : 'bg-white border border-[#E6DDD0] text-[#1C1714] hover:border-[#8E6345]'
              }`}
            >
              {lang === 'ar' ? cat.name_ar : cat.name_fr}
            </button>
          );
        })}
      </div>

      {/* Search, Price, Availability, Sort Controls */}
      <div className="bg-white border border-[#E6DDD0] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
        <div className="relative lg:col-span-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.nav.searchPlaceholder}
            aria-label={t.nav.searchPlaceholder}
            className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3.5 pe-9 text-sm focus:outline-none focus:border-[#8E6345]"
          />
          <Search className="w-4 h-4 text-[#8E6345] absolute end-3 top-3" />
        </div>

        <select
          value={availability}
          onChange={(e) => setAvailability(e.target.value as 'all' | 'in_stock' | 'out_of_stock')}
          aria-label={t.filters.availabilityAll}
          className="h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm focus:outline-none focus:border-[#8E6345]"
        >
          <option value="all">{t.filters.availabilityAll}</option>
          <option value="in_stock">{t.filters.availabilityInStock}</option>
          <option value="out_of_stock">{t.filters.availabilityOutOfStock}</option>
        </select>

        <input
          type="number"
          min="0"
          step="100"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          placeholder={`${t.filters.maxPrice} (${t.currency})`}
          aria-label={t.filters.maxPrice}
          className="h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm font-mono-num focus:outline-none focus:border-[#8E6345]"
        />

        <div className="flex items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'default' | 'price_asc' | 'price_desc')}
            aria-label={t.filters.sortDefault}
            className="flex-1 h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 text-sm focus:outline-none focus:border-[#8E6345]"
          >
            <option value="default">{t.filters.sortDefault}</option>
            <option value="price_asc">{t.filters.sortPriceAsc}</option>
            <option value="price_desc">{t.filters.sortPriceDesc}</option>
          </select>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setAvailability('all');
              setMaxPrice('');
              setSortBy('default');
            }}
            title={t.filters.reset}
            aria-label={t.filters.reset}
            className="w-10 h-10 rounded-lg border border-[#E6DDD0] hover:bg-[#FAF6F0] flex items-center justify-center text-[#6B5E53] cursor-pointer shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <section
        id="category-products-section"
        className="scroll-mt-24 md:scroll-mt-28 space-y-4 min-h-[65vh]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DDD0] pb-3">
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#1C1714]">
            {pageTitle}
          </h2>
          <div className="text-xs font-medium text-[#6B5E53] font-mono-num">
            {filtered.length} {t.filters.resultsCount}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeCategory?.id || 'all'}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
          >
            {filtered.length === 0 ? (
              <div className="bg-white border border-[#E6DDD0] rounded-2xl p-12 text-center space-y-3">
                <p className="text-[#6B5E53]">{t.product.noProducts}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setAvailability('all');
                    setMaxPrice('');
                    setSortBy('default');
                    navigate('/products');
                  }}
                  className="px-5 py-2 rounded-full bg-[#8E6345] text-white text-sm font-semibold cursor-pointer"
                >
                  {t.filters.reset}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filtered.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>
    </div>
  );
}
