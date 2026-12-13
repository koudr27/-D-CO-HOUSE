import { useState } from 'react';
import { ArrowLeft, ArrowRight, Banknote, ChevronDown, ChevronLeft, ChevronRight, Instagram, MessageCircle, Phone, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { BRAND_ASSETS } from '../data/seedData';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { scheduleSmoothScrollToElement, smoothScrollToElement } from '../utils/smoothScroll';

export function HomePage() {
  const { lang, dir, t } = useLanguage();
  const { categories, products, settings, navigate } = useStore();
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(null);

  const featuredProducts = products.filter((p) => p.is_featured).slice(0, 4);
  const displayFeatured = featuredProducts.length > 0 ? featuredProducts : products.slice(0, 4);
  const activeHomeCategory = selectedCategorySlug
    ? categories.find((c) => c.slug === selectedCategorySlug) || null
    : null;
  const displayedHomeProducts = activeHomeCategory
    ? products.filter((p) => p.category_id === activeHomeCategory.id)
    : products;

  const handleCategoryClick = (slug: string) => {
    setSelectedCategorySlug(slug);
    scheduleSmoothScrollToElement('home-products-section');
  };

  const handleShopNowClick = () => {
    if (selectedCategorySlug !== null) {
      setSelectedCategorySlug(null);
      scheduleSmoothScrollToElement('home-products-section');
      return;
    }
    smoothScrollToElement('home-products-section');
  };

  const waDigits = (settings.whatsapp_number || '+213660131093').replace(/[^0-9]/g, '');
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const ChevronDir = dir === 'rtl' ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-14 pb-8">
      {/* 1. Hero Banner */}
      <section className="relative min-h-[430px] md:min-h-[510px] w-full overflow-hidden bg-[#2A221C]">
        <SafeImage
          src={BRAND_ASSETS.heroBanner}
          alt="Deco House Interior Collection"
          className="absolute inset-0 w-full h-full object-cover"
          eager
        />
        <div
          className={`absolute inset-0 ${
            dir === 'rtl'
              ? 'bg-gradient-to-l from-[#15120F]/85 via-[#15120F]/55 to-[#15120F]/15'
              : 'bg-gradient-to-r from-[#15120F]/85 via-[#15120F]/55 to-[#15120F]/15'
          }`}
        />
        <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 py-16 md:py-24 flex items-center min-h-[430px] md:min-h-[510px]">
          <div className="max-w-xl space-y-5 text-[#FAF6F0]">
            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold leading-tight text-balance">
              {t.hero.headline}
            </h1>
            <p className="text-base sm:text-lg text-[#EAE2D6] leading-relaxed">
              {t.hero.subheadline}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleShopNowClick}
                className="btn-cta-shimmer h-12 px-7 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white font-semibold text-sm sm:text-base inline-flex items-center gap-2.5 shadow-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C89D72]"
              >
                <span>{t.hero.cta}</span>
                <ArrowIcon className="w-4 h-4 cta-icon" />
              </button>
              <button
                type="button"
                onClick={() => smoothScrollToElement('categories-section')}
                className="btn-cta-secondary h-12 px-6 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/30 font-medium text-sm sm:text-base backdrop-blur-sm inline-flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C89D72]"
              >
                <span>{t.hero.secondaryCta}</span>
                <ChevronDown className="w-4 h-4 cta-icon" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Demo prices transparency banner */}
      {products.some((p) => p.is_demo_price) && (
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 -mt-8 relative z-20">
          <div className="bg-white border border-[#E6DDD0] rounded-xl px-4 py-3 text-xs sm:text-sm text-[#6B5E53] flex items-center justify-between gap-4 shadow-sm">
            <span>{t.product.demoBanner}</span>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="text-[#8E6345] font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.admin}
            </button>
          </div>
        </div>
      )}

      {/* 2. Categories Section */}
      <section
        id="categories-section"
        className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6 scroll-mt-24 md:scroll-mt-28"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714]">
              {t.home.categoriesTitle}
            </h2>
            <p className="text-sm text-[#6B5E53] mt-1">{t.home.categoriesSubtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => {
            const catTitle = lang === 'ar' ? cat.name_ar : cat.name_fr;
            const catDesc = lang === 'ar' ? cat.description_ar : cat.description_fr;
            const isSelected = selectedCategorySlug === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryClick(cat.slug)}
                aria-pressed={isSelected}
                className={`group rounded-2xl p-3 flex items-center gap-4 text-start transition-colors cursor-pointer border ${
                  isSelected
                    ? 'bg-[#EFE4D6] border-[#8E6345] ring-2 ring-[#8E6345]/30'
                    : 'bg-[#F4ECE2] hover:bg-[#EFE4D6] border-[#E6DDD0]'
                }`}
              >
                <div className="w-24 h-24 rounded-xl overflow-hidden bg-white shrink-0 border border-[#E6DDD0]">
                  <SafeImage
                    src={cat.image_url}
                    alt={catTitle}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <h3 className="text-sm sm:text-base font-bold text-[#1C1714] line-clamp-2">
                    {catTitle}
                  </h3>
                  <p className="text-xs text-[#6B5E53] line-clamp-2">{catDesc}</p>
                </div>
                <span className="w-8 h-8 rounded-full bg-[#8E6345] text-white flex items-center justify-center shrink-0 group-hover:bg-[#7A5339] transition-colors">
                  <ChevronDir className="w-4 h-4" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Featured / Most Requested Products */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-px flex-1 bg-[#DFD3C3]" />
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714] whitespace-nowrap">
            {t.home.featuredTitle}
          </h2>
          <div className="h-px flex-1 bg-[#DFD3C3]" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {displayFeatured.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 4. All Products / Selected Category Products Section */}
      <section
        id="home-products-section"
        className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6 scroll-mt-24 md:scroll-mt-28"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714]">
              {activeHomeCategory
                ? lang === 'ar'
                  ? activeHomeCategory.name_ar
                  : activeHomeCategory.name_fr
                : t.home.allProductsTitle}
            </h2>
            {activeHomeCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategorySlug(null)}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold border border-[#E6DDD0] bg-white hover:border-[#8E6345] text-[#6B5E53] hover:text-[#1C1714] transition-colors cursor-pointer"
              >
                {t.filters.allCategories}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() =>
              activeHomeCategory
                ? navigate(`/category/${activeHomeCategory.slug}`, { scrollTop: false })
                : navigate('/products')
            }
            className="text-sm font-semibold text-[#8E6345] hover:text-[#7A5339] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>{t.home.viewAll}</span>
            <ArrowIcon className="w-4 h-4" />
          </button>
        </div>

        <div key={selectedCategorySlug || 'all'} className="category-products-enter">
          {displayedHomeProducts.length === 0 ? (
            <div className="bg-white border border-[#E6DDD0] rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm text-[#6B5E53]">{t.product.noProducts}</p>
              <button
                type="button"
                onClick={() => setSelectedCategorySlug(null)}
                className="px-5 py-2 rounded-full bg-[#8E6345] text-white text-xs font-semibold cursor-pointer"
              >
                {t.filters.allCategories}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayedHomeProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 5. Store Features & Delivery / COD Band */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-[#1C1714]">{t.home.feature1Title}</h3>
            <p className="text-sm text-[#6B5E53] leading-relaxed">{t.home.feature1Desc}</p>
          </div>
          <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center">
              <Banknote className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-[#1C1714]">{t.home.feature2Title}</h3>
            <p className="text-sm text-[#6B5E53] leading-relaxed">{t.home.feature2Desc}</p>
          </div>
          <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-[#1C1714]">{t.home.feature3Title}</h3>
            <p className="text-sm text-[#6B5E53] leading-relaxed">{t.home.feature3Desc}</p>
          </div>
        </div>

        {/* Delivery & Cash on Delivery Banner */}
        <div className="bg-[#F4ECE2] border border-[#E6DDD0] rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-start gap-4 max-w-3xl">
            <div className="w-12 h-12 rounded-xl bg-[#8E6345] text-white flex items-center justify-center shrink-0">
              <Truck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-[#1C1714]">{t.home.deliverySectionTitle}</h3>
              <p className="text-sm text-[#574C42] leading-relaxed">{t.home.deliverySectionDesc}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleShopNowClick}
            className="h-11 px-6 rounded-full bg-[#15120F] hover:bg-[#2A241E] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {t.hero.cta}
          </button>
        </div>

        {/* Direct Contact Strip */}
        <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[#1C1714]">{t.home.contactSectionTitle}</h3>
            <p className="text-sm text-[#6B5E53]">{t.home.contactSectionDesc}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={`https://wa.me/${waDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>
            <a
              href={`tel:${settings.whatsapp_number || '+213660131093'}`}
              className="h-10 px-4 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span className="font-mono-num" dir="ltr">
                {settings.phone || '0660131093'}
              </span>
            </a>
            <a
              href={settings.instagram_url || 'https://www.instagram.com/deco_house_16/'}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 rounded-full border border-[#E6DDD0] hover:border-[#8E6345] text-[#1C1714] text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Instagram className="w-4 h-4 text-[#8E6345]" />
              <span>Instagram</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
