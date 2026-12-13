import { useEffect, useRef, useState } from 'react';
import { Instagram, MessageCircle, Phone, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';

export function FloatingContactButton() {
  const { lang, t, dir } = useLanguage();
  const { settings, isCartDrawerOpen } = useStore();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const rawPhone = (settings.whatsapp_number || '+213660131093').trim();
  const waDigits = rawPhone.replace(/[^0-9]/g, '') || '213660131093';
  const telHref = `tel:${rawPhone.startsWith('+') ? rawPhone : `+${waDigits}`}`;
  const igHref = settings.instagram_url || 'https://www.instagram.com/deco_house_16/';

  const toggleMenu = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) setMounted(true);
      return next;
    });
  };

  useEffect(() => {
    if (isCartDrawerOpen && open) {
      setOpen(false);
    }
  }, [isCartDrawerOpen, open]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (isCartDrawerOpen) return null;

  return (
    <div
      ref={containerRef}
      dir="ltr"
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[45] flex flex-col items-end gap-3"
    >
      {mounted && (
        <motion.div
          dir={dir}
          role="menu"
          aria-hidden={!open}
          aria-label={t.contact.floatingLabel}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
          animate={
            open
              ? { opacity: 1, scale: 1 }
              : prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.94 }
          }
          transition={{
            duration: prefersReducedMotion ? 0.1 : 0.18,
            ease: [0.16, 1, 0.3, 1],
          }}
          onAnimationComplete={() => {
            if (!open) setMounted(false);
          }}
          style={{
            transformOrigin: 'bottom right',
            pointerEvents: open ? 'auto' : 'none',
          }}
          className="w-64 max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-[#E5DACB] shadow-[0_18px_40px_-10px_rgba(21,18,15,0.28)] p-2 flex flex-col gap-1"
        >
          <a
            href={`https://wa.me/${waDigits}`}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[#1C1714] hover:bg-[#FAF6F0] active:bg-[#F4ECE2] transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1 text-start">
              <div className="font-semibold leading-tight">WhatsApp</div>
              <div className="text-xs text-[#6B5E53] font-mono-num leading-tight mt-0.5" dir="ltr">
                +{waDigits}
              </div>
            </div>
          </a>

          <a
            href={telHref}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[#1C1714] hover:bg-[#FAF6F0] active:bg-[#F4ECE2] transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center shrink-0">
              <Phone className="w-4 h-4 shrink-0" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1 text-start">
              <div className="font-semibold leading-tight">{t.contact.callCta}</div>
              <div className="text-xs text-[#6B5E53] font-mono-num leading-tight mt-0.5" dir="ltr">
                {settings.phone || '0660131093'}
              </div>
            </div>
          </a>

          <a
            href={igHref}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-[#1C1714] hover:bg-[#FAF6F0] active:bg-[#F4ECE2] transition-colors"
          >
            <span className="w-9 h-9 rounded-full bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <Instagram className="w-4 h-4 shrink-0" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1 text-start">
              <div className="font-semibold leading-tight">Instagram</div>
              <div className="text-xs text-[#6B5E53] truncate leading-tight mt-0.5" dir="ltr">
                @deco_house_16
              </div>
            </div>
          </a>
        </motion.div>
      )}

      <button
        type="button"
        dir={dir}
        onClick={toggleMenu}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={open ? (lang === 'ar' ? 'إغلاق قائمة التواصل' : 'Fermer le menu contact') : t.contact.floatingLabel}
        className="w-12 h-12 sm:w-auto sm:px-4 rounded-full bg-[#8E6345] hover:bg-[#7A5339] active:scale-95 text-white shadow-[0_10px_25px_-5px_rgba(21,18,15,0.45)] border border-[#C89D72]/35 flex items-center justify-center gap-2 text-sm font-semibold transition-all duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C89D72]"
      >
        {open ? (
          <X className="w-5 h-5 shrink-0" strokeWidth={2.25} />
        ) : (
          <MessageCircle className="w-5 h-5 shrink-0" strokeWidth={2.25} />
        )}
        <span className="hidden sm:inline whitespace-nowrap">
          {open ? (lang === 'ar' ? 'إغلاق' : 'Fermer') : t.contact.floatingLabel}
        </span>
      </button>
    </div>
  );
}
