import React, { useState } from 'react';
import { Globe, Menu, Search, ShoppingBag, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BRAND_ASSETS } from '../data/seedData';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { SafeImage } from './SafeImage';
import { LUXURY_EASE, ScrollProgressBar } from './MotionPrimitives';

export function Header() {
  const { lang, dir, toggleLang, t } = useLanguage();
  const { currentPath, navigate, cartCount, setCartDrawerOpen } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const cleanPath = currentPath.split('?')[0];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    navigate(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products');
    setMobileMenuOpen(false);
  };

  const navItems = [
    { path: '/', label: t.nav.home },
    { path: '/products', label: t.nav.products },
    { path: '/contact', label: t.nav.contact },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#15120F]/95 backdrop-blur-md text-[#FAF6F0] border-b border-white/10">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 md:h-20 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Brand Mark */}
        <button
          type="button"
          onClick={() => navigate('/')}
          className="group flex items-center gap-3 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C89D72] rounded-lg"
        >
          <div className="w-10 h-10 md:w-12 md:h-12 rounded-full overflow-hidden border-2 border-[#C89D72]/70 shrink-0 bg-[#8E6345] transition-transform duration-300 group-hover:scale-105">
            <SafeImage src={BRAND_ASSETS.logo} alt="Deco House" className="w-full h-full object-cover" eager />
          </div>
          <span className="font-display text-lg md:text-xl font-bold tracking-wide text-[#FAF6F0] whitespace-nowrap">
            DÉCO HOUSE
          </span>
        </button>

        {/* Zone 2: Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-7 text-sm font-medium">
          {navItems.map((item) => {
            const active = cleanPath === item.path;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-[#C89D72]' : 'text-[#EAE2D6] hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="header-active-nav"
                    transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                    className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-[#C89D72] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Desktop Search */}
        <form onSubmit={handleSearch} className="hidden md:flex items-center flex-1 max-w-xs relative">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.nav.searchPlaceholder}
            aria-label={t.nav.searchPlaceholder}
            className="w-full h-10 bg-[#25201B] text-[#FAF6F0] placeholder-[#9D9184] text-sm rounded-full px-4 pe-10 border border-white/10 focus:outline-none focus:border-[#C89D72] transition-colors"
          />
          <button
            type="submit"
            aria-label={t.nav.searchPlaceholder}
            className="absolute end-3 text-[#C89D72] hover:text-white transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
        </form>

        {/* Zone 3: Actions (Language Switch, Cart, Mobile Menu) */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            className="h-9 px-3 rounded-lg bg-[#25201B] hover:bg-[#332C25] border border-white/10 text-xs font-semibold text-[#FAF6F0] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            aria-label={lang === 'ar' ? 'Passer en français' : 'التبديل إلى العربية'}
          >
            <Globe className="w-3.5 h-3.5 text-[#C89D72]" />
            <span>{lang === 'ar' ? 'FR' : 'عربي'}</span>
          </button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => setCartDrawerOpen(true)}
            aria-label={t.cart.title}
            className="relative h-9 px-3 rounded-lg bg-[#8E6345] hover:bg-[#7A5339] text-white flex items-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            <ShoppingBag className="w-4 h-4" />
            <motion.span
              key={cartCount}
              initial={{ scale: 0.7, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 450, damping: 22 }}
              className="font-mono-num text-xs font-semibold tabular-nums"
            >
              {cartCount}
            </motion.span>
          </motion.button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Menu"
            aria-expanded={mobileMenuOpen}
            className="lg:hidden w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-[#FAF6F0] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      <AnimatePresence initial={false}>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: LUXURY_EASE }}
            className="lg:hidden overflow-hidden bg-[#1D1915] border-t border-white/10"
          >
            <div className="px-4 py-4 space-y-4">
              <form onSubmit={handleSearch} className="relative flex items-center">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.nav.searchPlaceholder}
                  className="w-full h-11 bg-[#2A241E] text-[#FAF6F0] placeholder-[#9D9184] text-sm rounded-lg px-4 pe-10 border border-white/10 focus:outline-none focus:border-[#C89D72]"
                />
                <button type="submit" aria-label={t.nav.searchPlaceholder} className="absolute end-3 text-[#C89D72]">
                  <Search className="w-4 h-4" />
                </button>
              </form>
              <div className="flex flex-col gap-1">
                {navItems.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => {
                      navigate(item.path);
                      setMobileMenuOpen(false);
                    }}
                    className={`text-start px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      cleanPath === item.path ? 'bg-[#8E6345]/20 text-[#C89D72]' : 'text-[#EAE2D6] hover:bg-white/5'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ScrollProgressBar dir={dir} />
    </header>
  );
}
