import { useLanguage } from '../context/LanguageContext';

export function LegalPage({ type }: { type: 'privacy' | 'terms' }) {
  const { t } = useLanguage();
  const title = type === 'privacy' ? t.legal.privacyTitle : t.legal.termsTitle;
  const paragraphs = type === 'privacy' ? t.legal.privacyBody : t.legal.termsBody;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-[#E6DDD0] rounded-2xl p-7 sm:p-10 space-y-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714]">{title}</h1>
        <div className="space-y-4 text-sm sm:text-base text-[#4B4138] leading-relaxed">
          {paragraphs.map((text, idx) => (
            <p key={idx}>{text}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
