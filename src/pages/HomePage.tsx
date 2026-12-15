import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Banknote, ChevronDown, ChevronLeft, ChevronRight, Instagram, MessageCircle, Phone, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { BRAND_ASSETS } from '../data/seedData';
import { ProductCard } from '../components/ProductCard';
import { SafeImage } from '../components/SafeImage';
import { LUXURY_EASE, RevealSection, StaggerGrid, StaggerItem } from '../components/MotionPrimitives';
import { HowToOrderSection } from '../components/HowToOrderSection';
import { scheduleSmoothScrollToElement, smoothScrollToElement } from '../utils/smoothScroll';
import { safeExternalUrl } from '../utils/safeUrl';

function splitHeroHeadline(headline: string): [string, string] {
  const ellipsisIdx = headline.indexOf('...');
  if (ellipsisIdx !== -1) {
    const splitAt = ellipsisIdx + 3;
    return [headline.slice(0, splitAt).trim(), headline.slice(splitAt).trim()];
  }
  const pourIdx = headline.indexOf(' pour ');
  if (pourIdx !== -1) {
    return [headline.slice(0, pourIdx).trim(), headline.slice(pourIdx + 1).trim()];
  }
  const words = headline.trim().split(/\s+/);
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
}

export function HomePage() {
  const { lang, dir, t } = useLanguage();
  const { categories, products, settings, navigate } = useStore();
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const heroRef = useRef<HTMLElement>(null);

  const heroSlides = BRAND_ASSETS.heroSlides;
  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroParallaxY = useTransform(heroScrollProgress, [0, 1], ['0%', '14%']);

  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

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
  const [headlineLine1, headlineLine2] = splitHeroHeadline(t.hero.headline);

  return (
    <div className="space-y-14 pb-8">
      {/* 1. Hero Cinema Showcase */}
      <section
        ref={heroRef}
        className="relative min-h-[450px] md:min-h-[540px] w-full overflow-hidden bg-[#2A221C]"
      >
        <motion.div
          style={{ y: heroParallaxY }}
          className="absolute inset-0 will-change-transform"
        >
          <AnimatePresence mode="sync" initial={false}>
            <motion.div
              key={heroSlides[activeSlide]}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.15, ease: LUXURY_EASE }}
              className="absolute inset-0"
            >
              <SafeImage
                src={heroSlides[activeSlide]}
                alt="Deco House Interior Collection"
                className="w-full h-full object-cover hero-ken-burns"
                eager
              />
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* Subtle warm golden ambient light overlay */}
        <div
          aria-hidden="true"
          className="ambient-gold-glow pointer-events-none absolute -top-24 -end-24 w-[420px] h-[420px] rounded-full bg-[radial-gradient(circle,rgba(200,157,114,0.28)_0%,transparent_70%)] z-[1]"
        />

        <div
          className={`absolute inset-0 z-[2] ${
            dir === 'rtl'
              ? 'bg-gradient-to-l from-[#15120F]/88 via-[#15120F]/56 to-[#15120F]/18'
              : 'bg-gradient-to-r from-[#15120F]/88 via-[#15120F]/56 to-[#15120F]/18'
          }`}
        />

        <div className="relative z-10 max-w-[1280px] mx-auto px-4 sm:px-6 py-16 md:py-24 flex items-center min-h-[450px] md:min-h-[540px]">
          <div className="max-w-xl space-y-5 text-[#FAF6F0]">
            <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold leading-tight text-balance hero-headline-float">
              <span className="hero-headline-line hero-headline-line-1">
                {headlineLine1}{' '}
              </span>
              {headlineLine2 && (
                <span className="hero-headline-line hero-headline-line-2">
                  {headlineLine2}
                </span>
              )}
            </h1>
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1, ease: LUXURY_EASE }}
              className="text-base sm:text-lg text-[#EAE2D6] leading-relaxed"
            >
              {t.hero.subheadline}
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.18, ease: LUXURY_EASE }}
              className="flex flex-wrap items-center gap-3 pt-2"
            >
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
            </motion.div>
          </div>
        </div>

        {/* Minimal editorial scene switcher bars */}
        <div
          className="absolute bottom-5 end-5 sm:end-8 z-20 flex items-center gap-2"
          aria-label="Hero showcase scenes"
        >
          {heroSlides.map((slideUrl, idx) => {
            const isCurrent = idx === activeSlide;
            return (
              <button
                key={slideUrl}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Scene ${idx + 1}`}
                aria-pressed={isCurrent}
                className="h-5 px-0.5 flex items-center cursor-pointer group"
              >
                <span className="relative block w-8 sm:w-10 h-1 rounded-full bg-white/30 overflow-hidden transition-colors group-hover:bg-white/50">
                  {isCurrent && (
                    <span
                      key={`fill-${activeSlide}`}
                      className="absolute inset-0 bg-[#C89D72] rounded-full ambient-reel-bar"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Demo prices transparency banner */}
      {products.some((p) => p.is_demo_price) && (
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 -mt-8 relative z-20">
          <div className="bg-white border border-[#E6DDD0] rounded-xl px-4 py-3 text-xs sm:text-sm text-[#6B5E53] shadow-sm">
            <span>{t.product.demoBanner}</span>
          </div>
        </div>
      )}

      {/* 2. Categories Section */}
      <RevealSection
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

        <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => {
            const catTitle = lang === 'ar' ? cat.name_ar : cat.name_fr;
            const catDesc = lang === 'ar' ? cat.description_ar : cat.description_fr;
            const isSelected = selectedCategorySlug === cat.slug;
            return (
              <StaggerItem key={cat.id}>
                <motion.button
                  type="button"
                  onClick={() => handleCategoryClick(cat.slug)}
                  aria-pressed={isSelected}
                  whileHover={{ y: -3 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.2, ease: LUXURY_EASE }}
                  className={`group w-full rounded-2xl p-3 flex items-center gap-4 text-start transition-[background-color,border-color,box-shadow] duration-200 cursor-pointer border card-sheen ${
                    isSelected
                      ? 'bg-[#EFE4D6] border-[#8E6345] ring-2 ring-[#8E6345]/30 shadow-sm'
                      : 'bg-[#F4ECE2] hover:bg-[#EFE4D6] border-[#E6DDD0] hover:shadow-md'
                  }`}
                >
                  <div className="w-24 h-24 rounded-xl overflow-hidden bg-white shrink-0 border border-[#E6DDD0]">
                    <SafeImage
                      src={cat.image_url}
                      alt={catTitle}
                      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-108"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <h3 className="text-sm sm:text-base font-bold text-[#1C1714] line-clamp-2">
                      {catTitle}
                    </h3>
                    <p className="text-xs text-[#6B5E53] line-clamp-2">{catDesc}</p>
                  </div>
                  <span
                    className={`w-8 h-8 rounded-full bg-[#8E6345] text-white flex items-center justify-center shrink-0 group-hover:bg-[#7A5339] transition-all duration-200 ${
                      dir === 'rtl' ? 'group-hover:-translate-x-0.5' : 'group-hover:translate-x-0.5'
                    }`}
                  >
                    <ChevronDir className="w-4 h-4" />
                  </span>
                </motion.button>
              </StaggerItem>
            );
          })}
        </StaggerGrid>
      </RevealSection>

      {/* 3. Featured / Most Requested Products */}
      <RevealSection className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-center gap-4">
          <div className="h-px flex-1 bg-[#DFD3C3]" />
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714] whitespace-nowrap">
            {t.home.featuredTitle}
          </h2>
          <div className="h-px flex-1 bg-[#DFD3C3]" />
        </div>

        <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {displayFeatured.map((product) => (
            <StaggerItem key={product.id}>
              <ProductCard product={product} />
            </StaggerItem>
          ))}
        </StaggerGrid>
      </RevealSection>

      {/* 4. All Products / Selected Category Products Section */}
      <RevealSection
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
            className="text-sm font-semibold text-[#8E6345] hover:text-[#7A5339] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap group"
          >
            <span>{t.home.viewAll}</span>
            <ArrowIcon
              className={`w-4 h-4 transition-transform duration-200 ${
                dir === 'rtl' ? 'group-hover:-translate-x-1' : 'group-hover:translate-x-1'
              }`}
            />
          </button>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={selectedCategorySlug || 'all'}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.26, ease: LUXURY_EASE }}
          >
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
          </motion.div>
        </AnimatePresence>
      </RevealSection>

      {/* 4.5. How to Order Section */}
      <HowToOrderSection />

      {/* 5. Store Features, Atelier Editorial Showcase & COD Band */}
      <RevealSection className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <StaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <StaggerItem>
            <div className="h-full bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-2.5 transition-shadow duration-300 hover:shadow-md">
              <div className="w-10 h-10 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#1C1714]">{t.home.feature1Title}</h3>
              <p className="text-sm text-[#6B5E53] leading-relaxed">{t.home.feature1Desc}</p>
            </div>
          </StaggerItem>
          <StaggerItem>
            <div className="h-full bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-2.5 transition-shadow duration-300 hover:shadow-md">
              <div className="w-10 h-10 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center">
                <Banknote className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#1C1714]">{t.home.feature2Title}</h3>
              <p className="text-sm text-[#6B5E53] leading-relaxed">{t.home.feature2Desc}</p>
            </div>
          </StaggerItem>
          <StaggerItem>
            <div className="h-full bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-2.5 transition-shadow duration-300 hover:shadow-md">
              <div className="w-10 h-10 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-[#1C1714]">{t.home.feature3Title}</h3>
              <p className="text-sm text-[#6B5E53] leading-relaxed">{t.home.feature3Desc}</p>
            </div>
          </StaggerItem>
        </StaggerGrid>

        {/* Editorial Craftsmanship + Delivery & Cash on Delivery Banner */}
        <div className="bg-[#F4ECE2] border border-[#E6DDD0] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 relative min-h-[220px] sm:min-h-[260px] overflow-hidden group card-sheen bg-[#EFE4D6]">
            <SafeImage
              src={BRAND_ASSETS.craftsmanshipShowcase}
              alt={t.home.whyTitle}
              className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            />
          </div>
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center gap-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#8E6345] text-white flex items-center justify-center shrink-0">
                <Truck className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-[#1C1714]">{t.home.deliverySectionTitle}</h3>
                <p className="text-sm text-[#574C42] leading-relaxed">{t.home.deliverySectionDesc}</p>
              </div>
            </div>
            <div>
              <button
                type="button"
                onClick={handleShopNowClick}
                className="btn-cta-shimmer h-11 px-6 rounded-full bg-[#15120F] hover:bg-[#2A241E] text-white text-sm font-semibold whitespace-nowrap inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>{t.hero.cta}</span>
                <ArrowIcon className="w-4 h-4 cta-icon" />
              </button>
            </div>
          </div>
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
              className="h-10 px-4 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>
            <a
              href={`tel:${settings.whatsapp_number || '+213660131093'}`}
              className="h-10 px-4 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white text-sm font-semibold inline-flex items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <Phone className="w-4 h-4" />
              <span className="font-mono-num" dir="ltr">
                {settings.phone || '0660131093'}
              </span>
            </a>
            <a
              href={safeExternalUrl(settings.instagram_url, 'https://www.instagram.com/deco_house_16/')}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-4 rounded-full border border-[#E6DDD0] hover:border-[#8E6345] text-[#1C1714] text-sm font-semibold inline-flex items-center gap-2 transition-transform duration-200 hover:-translate-y-0.5"
            >
              <Instagram className="w-4 h-4 text-[#8E6345]" />
              <span>Instagram</span>
            </a>
          </div>
        </div>
      </RevealSection>
    </div>
  );
}
