import { Instagram, MessageCircle, Phone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';
import { safeExternalUrl } from '../utils/safeUrl';

export function ContactPage() {
  const { t } = useLanguage();
  const { settings } = useStore();
  const waDigits = (settings.whatsapp_number || '+213660131093').replace(/[^0-9]/g, '');

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="text-center space-y-2 max-w-xl mx-auto">
        <h1 className="font-display text-3xl font-bold text-[#1C1714]">{t.contact.title}</h1>
        <p className="text-sm sm:text-base text-[#6B5E53]">{t.contact.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-4">
          <div className="w-11 h-11 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center">
            <Phone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-[#1C1714]">{t.contact.phoneTitle}</h2>
            <p className="font-mono-num text-sm text-[#6B5E53] mt-1" dir="ltr">
              {settings.phone || '0660131093'}
            </p>
          </div>
          <a
            href={`tel:${settings.whatsapp_number || '+213660131093'}`}
            className="inline-flex h-10 px-5 rounded-full bg-[#8E6345] hover:bg-[#7A5339] text-white text-sm font-semibold items-center transition-colors"
          >
            {t.contact.callCta}
          </a>
        </div>

        <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-4">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-[#1C1714]">{t.contact.whatsappTitle}</h2>
            <p className="font-mono-num text-sm text-[#6B5E53] mt-1" dir="ltr">
              +{waDigits}
            </p>
          </div>
          <a
            href={`https://wa.me/${waDigits}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 px-5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold items-center transition-colors"
          >
            {t.contact.whatsappCta}
          </a>
        </div>

        <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 space-y-4">
          <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
            <Instagram className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-[#1C1714]">{t.contact.instagramTitle}</h2>
            <p className="text-sm text-[#6B5E53] mt-1" dir="ltr">
              @deco_house_16
            </p>
          </div>
          <a
            href={safeExternalUrl(settings.instagram_url, 'https://www.instagram.com/deco_house_16/')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 px-5 rounded-full bg-[#15120F] hover:bg-[#2A241E] text-white text-sm font-semibold items-center transition-colors"
          >
            {t.contact.instagramCta}
          </a>
        </div>
      </div>
    </div>
  );
}
