import { Instagram, MessageCircle, Phone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { BRAND_ASSETS } from '../data/seedData';
import { SafeImage } from './SafeImage';
import { safeExternalUrl } from '../utils/safeUrl';

export function Footer() {
  const { t } = useLanguage();
  const { navigate, settings } = useStore();

  const waClean = (settings.whatsapp_number || '+213660131093').replace(/[^0-9]/g, '');

  return (
    <footer className="bg-[#15120F] text-[#EAE2D6] border-t border-white/10 mt-16">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-10">
        {/* Brand column */}
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full overflow-hidden border border-[#C89D72]/60">
              <SafeImage src={BRAND_ASSETS.logo} alt="Deco House" className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="font-display text-lg font-bold text-white">DÉCO HOUSE</div>
              <p className="text-xs text-[#C89D72]">{t.footer.tagline}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 pt-2">
            <a
              href={safeExternalUrl(settings.instagram_url, 'https://www.instagram.com/deco_house_16/')}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="w-9 h-9 rounded-full border border-white/15 hover:border-[#C89D72] hover:text-[#C89D72] flex items-center justify-center transition-colors"
            >
              <Instagram className="w-4 h-4" />
            </a>
            <a
              href={`https://wa.me/${waClean}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              className="w-9 h-9 rounded-full border border-white/15 hover:border-[#C89D72] hover:text-[#C89D72] flex items-center justify-center transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
            </a>
            <a
              href={`tel:${settings.whatsapp_number || '+213660131093'}`}
              aria-label={t.contact.callCta}
              className="w-9 h-9 rounded-full border border-white/15 hover:border-[#C89D72] hover:text-[#C89D72] flex items-center justify-center transition-colors"
            >
              <Phone className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Navigation links */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">{t.footer.linksTitle}</h3>
          <ul className="space-y-2 text-sm text-[#BFB3A5]">
            <li>
              <button type="button" onClick={() => navigate('/')} className="hover:text-[#C89D72] transition-colors cursor-pointer">
                {t.nav.home}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/products')} className="hover:text-[#C89D72] transition-colors cursor-pointer">
                {t.nav.products}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/contact')} className="hover:text-[#C89D72] transition-colors cursor-pointer">
                {t.nav.contact}
              </button>
            </li>
          </ul>
        </div>

        {/* Legal & support */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-white">{t.footer.legalTitle}</h3>
          <ul className="space-y-2 text-sm text-[#BFB3A5]">
            <li>
              <button type="button" onClick={() => navigate('/privacy-policy')} className="hover:text-[#C89D72] transition-colors cursor-pointer">
                {t.footer.privacy}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => navigate('/terms')} className="hover:text-[#C89D72] transition-colors cursor-pointer">
                {t.footer.terms}
              </button>
            </li>
            <li className="pt-1 font-mono-num text-xs text-[#C89D72]">
              {settings.phone || '0660131093'}
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 pt-4 pb-20 sm:pb-16 px-4 sm:px-6">
        <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#9D9184]">
          <span>{t.footer.rights}</span>
          <span>{t.checkout.paymentMethodLabel}</span>
        </div>
      </div>
    </footer>
  );
}
