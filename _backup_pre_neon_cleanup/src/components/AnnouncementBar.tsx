import React from 'react';
import { Sparkles, ShieldCheck, Truck, Clock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export function AnnouncementBar() {
  const { lang } = useLanguage();

  const messagesAr = [
    { text: 'شحن سريع وآمن عبر 58 ولاية', icon: Truck },
    { text: 'الدفع عند الاستلام بكل فخر', icon: ShieldCheck },
    { text: 'جودة دقيقة وتصاميم ذهبية راقية', icon: Sparkles },
    { text: 'خدمة العملاء في خدمتكم طوال الأسبوع', icon: Clock },
  ];

  const messagesFr = [
    { text: 'Livraison rapide et sécurisée à travers 58 wilayas', icon: Truck },
    { text: 'Paiement à la livraison', icon: ShieldCheck },
    { text: 'Finitions raffinées et design doré', icon: Sparkles },
    { text: 'Service client à votre écoute', icon: Clock },
  ];

  const messages = lang === 'ar' ? messagesAr : messagesFr;

  const renderGroup = (keyPrefix: string) => (
    <div className="flex items-center gap-10 shrink-0 select-none">
      {messages.map((item, idx) => {
        const Icon = item.icon;
        return (
          <div key={`${keyPrefix}-${idx}`} className="flex items-center gap-2.5 shrink-0 whitespace-nowrap px-3">
            <Icon className="w-3.5 h-3.5 text-[#C89D72] shrink-0" />
            <span className="text-xs font-medium text-[#F4ECE2]/95 tracking-wide">{item.text}</span>
            <span className="w-1 h-1 rounded-full bg-[#C89D72]/60 ms-8 inline-block shrink-0" />
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="bg-[#15120F] text-[#E2C290] border-b border-[#C89D72]/20 h-8 sm:h-9 flex items-center relative z-40 overflow-hidden w-full select-none">
      <div className="w-full overflow-hidden relative h-full flex items-center">
        <div className="announcement-track" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
          {renderGroup('g1')}
          {renderGroup('g2')}
        </div>
      </div>
    </div>
  );
}
