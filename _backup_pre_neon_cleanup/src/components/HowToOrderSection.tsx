import { PhoneCall, ShoppingBag, Truck } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { LUXURY_EASE } from './MotionPrimitives';

export function HowToOrderSection() {
  const { dir, t } = useLanguage();

  const steps = [
    {
      num: '01',
      title: t.home.howToOrderStep1Title,
      desc: t.home.howToOrderStep1Desc,
      Icon: ShoppingBag,
    },
    {
      num: '02',
      title: t.home.howToOrderStep2Title,
      desc: t.home.howToOrderStep2Desc,
      Icon: PhoneCall,
    },
    {
      num: '03',
      title: t.home.howToOrderStep3Title,
      desc: t.home.howToOrderStep3Desc,
      Icon: Truck,
    },
  ];

  const desktopOrigin = dir === 'rtl' ? '100% 50%' : '0% 50%';

  return (
    <section
      id="how-to-order-section"
      aria-labelledby="how-to-order-heading"
      className="max-w-[1280px] mx-auto px-4 sm:px-6 overflow-x-clip"
    >
      <div className="rounded-3xl bg-[#F4ECE2]/70 border border-[#E6DDD0] px-5 py-10 sm:px-8 sm:py-12 lg:px-12 lg:py-14 space-y-10">
        {/* Section Title — fades in first */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.48, ease: LUXURY_EASE }}
          className="text-center max-w-xl mx-auto space-y-2"
        >
          <h2
            id="how-to-order-heading"
            className="font-display text-2xl sm:text-3xl font-bold text-[#1C1714] text-balance"
          >
            {t.home.howToOrderTitle}
          </h2>
          <p className="text-sm sm:text-base text-[#6B5E53]">{t.home.howToOrderSubtitle}</p>
        </motion.div>

        {/* Desktop & Tablet Horizontal 3-Step Flow */}
        <div className="hidden md:block relative">
          {/* Connecting Line Track (between step 1 node center and step 3 node center) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[1.625rem] inset-x-[16.6667%] h-[2px] bg-[#DFD3C3] rounded-full overflow-hidden"
          >
            <motion.div
              initial={{ scaleX: 0 }}
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.9, delay: 0.22, ease: LUXURY_EASE }}
              style={{ transformOrigin: desktopOrigin }}
              className="h-full w-full bg-gradient-to-r from-[#8E6345] via-[#C89D72] to-[#8E6345] will-change-transform"
            />
          </div>

          <div className="grid grid-cols-3 gap-6 lg:gap-8 relative z-10 items-stretch">
            {steps.map(({ num, title, desc, Icon }, idx) => {
              const stepDelay = 0.16 + idx * 0.2;
              return (
                <div key={num} className="flex flex-col items-center">
                  {/* Animated Step Number Node on the Timeline */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.72 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{ duration: 0.42, delay: stepDelay, ease: LUXURY_EASE }}
                    className="w-13 h-13 rounded-full bg-[#15120F] text-[#FAF6F0] border-2 border-[#C89D72] shadow-sm flex items-center justify-center font-mono-num text-sm font-bold tabular-nums mb-5 will-change-transform"
                  >
                    {num}
                  </motion.div>

                  {/* Step Card */}
                  <motion.article
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -4 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{ duration: 0.5, delay: stepDelay, ease: LUXURY_EASE }}
                    className="group w-full h-full bg-white border border-[#E6DDD0] hover:border-[#C89D72]/80 rounded-2xl p-6 text-center shadow-[0_8px_24px_-16px_rgba(28,23,20,0.12)] hover:shadow-[0_18px_36px_-16px_rgba(28,23,20,0.18)] transition-[border-color,box-shadow] duration-300 flex flex-col items-center gap-3.5 will-change-transform"
                  >
                    <motion.div
                      initial={{ opacity: 0, scale: 0.78, rotate: dir === 'rtl' ? 6 : -6 }}
                      whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{ duration: 0.45, delay: stepDelay + 0.1, ease: LUXURY_EASE }}
                      className="w-12 h-12 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] text-[#8E6345] flex items-center justify-center transition-transform duration-200 group-hover:scale-105 group-hover:bg-[#F4ECE2]"
                    >
                      <Icon className="w-5 h-5" strokeWidth={2} />
                    </motion.div>
                    <span className="text-xs font-semibold text-[#8E6345]">
                      {t.home.howToOrderStepLabel} {idx + 1}
                    </span>
                    <h3 className="text-lg font-bold text-[#1C1714] leading-snug transition-colors group-hover:text-[#7A5339]">
                      {title}
                    </h3>
                    <p className="text-sm text-[#574C42] leading-relaxed">{desc}</p>
                  </motion.article>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile Vertical Timeline Flow */}
        <div className="md:hidden relative space-y-5">
          {/* Vertical Connecting Line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-6 bottom-6 start-[1.3125rem] w-[2px] bg-[#DFD3C3] rounded-full overflow-hidden"
          >
            <motion.div
              initial={{ scaleY: 0 }}
              whileInView={{ scaleY: 1 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.9, delay: 0.2, ease: LUXURY_EASE }}
              style={{ transformOrigin: '50% 0%' }}
              className="w-full h-full bg-gradient-to-b from-[#8E6345] via-[#C89D72] to-[#8E6345] will-change-transform"
            />
          </div>

          {steps.map(({ num, title, desc, Icon }, idx) => {
            const stepDelay = 0.14 + idx * 0.18;
            return (
              <div key={num} className="relative flex items-start gap-4">
                {/* Timeline Step Node */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.75 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.38, delay: stepDelay, ease: LUXURY_EASE }}
                  className="relative z-10 w-11 h-11 rounded-full bg-[#15120F] text-[#FAF6F0] border-2 border-[#C89D72] shadow-sm flex items-center justify-center font-mono-num text-xs font-bold tabular-nums shrink-0 mt-1"
                >
                  {num}
                </motion.div>

                {/* Step Card */}
                <motion.article
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{ duration: 0.45, delay: stepDelay, ease: LUXURY_EASE }}
                  className="flex-1 min-w-0 bg-white border border-[#E6DDD0] rounded-2xl p-4 sm:p-5 shadow-[0_6px_18px_-12px_rgba(28,23,20,0.12)] space-y-2"
                >
                  <div className="flex items-center gap-3">
                    <motion.div
                      initial={{ opacity: 0, scale: 0.8 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{ duration: 0.4, delay: stepDelay + 0.08, ease: LUXURY_EASE }}
                      className="w-10 h-10 rounded-xl bg-[#FAF6F0] border border-[#E6DDD0] text-[#8E6345] flex items-center justify-center shrink-0"
                    >
                      <Icon className="w-5 h-5" strokeWidth={2} />
                    </motion.div>
                    <div className="min-w-0">
                      <span className="block text-[11px] font-semibold text-[#8E6345]">
                        {t.home.howToOrderStepLabel} {idx + 1}
                      </span>
                      <h3 className="text-base font-bold text-[#1C1714] leading-snug">{title}</h3>
                    </div>
                  </div>
                  <p className="text-sm text-[#574C42] leading-relaxed">{desc}</p>
                </motion.article>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
