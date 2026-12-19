import { useEffect } from 'react';
import { MotionConfig } from 'motion/react';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { Header } from './components/Header';
import { AnnouncementBar } from './components/AnnouncementBar';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { FloatingContactButton } from './components/FloatingContactButton';
import { HomePage } from './pages/HomePage';
import { ProductsPage } from './pages/ProductsPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ContactPage } from './pages/ContactPage';
import { LegalPage } from './pages/LegalPage';
import { AdminPage } from './pages/AdminPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { PageTransition } from './components/MotionPrimitives';

function RouteMetadataSync() {
  const { lang, t } = useLanguage();
  const { currentPath, products, categories } = useStore();
  const cleanPath = currentPath.split('?')[0];

  useEffect(() => {
    let title =
      lang === 'ar'
        ? 'Deco House – ديكور منزلك بأسلوب عصري وأنيق'
        : 'Deco House – Décoration intérieure élégante en Algérie';
    let desc =
      lang === 'ar'
        ? 'متجر Deco House للديكور المنزلي الفاخر في الجزائر: صواني التقديم الذهبية، حوامل العرض، علب المجوهرات والمرايا مع الدفع عند الاستلام.'
        : 'Boutique algérienne Deco House de décoration intérieure : plateaux dorés, présentoirs, boîtes à bijoux et miroirs avec paiement à la livraison.';

    if (cleanPath === '/products') {
      title = `${t.home.allProductsTitle} | Deco House`;
    } else if (cleanPath.startsWith('/category/')) {
      const slug = cleanPath.replace('/category/', '');
      const cat = categories.find((c) => c.slug === slug);
      if (cat) {
        title = `${lang === 'ar' ? cat.name_ar : cat.name_fr} | Deco House`;
        desc = lang === 'ar' ? cat.description_ar : cat.description_fr;
      }
    } else if (cleanPath.startsWith('/product/')) {
      const slug = cleanPath.replace('/product/', '');
      const prod = products.find((p) => p.slug === slug);
      if (prod) {
        title = `${lang === 'ar' ? prod.name_ar : prod.name_fr} | Deco House`;
        desc = lang === 'ar' ? prod.description_ar : prod.description_fr;
      }
    } else if (cleanPath === '/cart') {
      title = `${t.cart.title} | Deco House`;
    } else if (cleanPath === '/checkout') {
      title = `${t.checkout.title} | Deco House`;
    } else if (cleanPath === '/contact') {
      title = `${t.contact.title} | Deco House`;
    } else if (cleanPath === '/privacy-policy') {
      title = `${t.legal.privacyTitle} | Deco House`;
    } else if (cleanPath === '/terms') {
      title = `${t.legal.termsTitle} | Deco House`;
    } else if (cleanPath === '/admin') {
      title = `${t.admin.title} | Deco House`;
    } else if (cleanPath === '/reset-password') {
      title = `${t.admin.resetPasswordPage?.title || 'إعادة تعيين كلمة المرور'} | Deco House`;
    }

    document.title = title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', desc);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', desc);
  }, [cleanPath, lang, t, products, categories]);

  return null;
}

function AppRouter() {
  const { currentPath } = useStore();
  const cleanPath = currentPath.split('?')[0].replace(/\/+$/, '') || '/';

  let page = <HomePage />;
  if (cleanPath === '/products') {
    page = <ProductsPage />;
  } else if (cleanPath.startsWith('/category/')) {
    page = <ProductsPage categorySlug={cleanPath.replace('/category/', '')} />;
  } else if (cleanPath.startsWith('/product/')) {
    page = <ProductDetailPage slug={cleanPath.replace('/product/', '')} />;
  } else if (cleanPath === '/cart') {
    page = <CartPage />;
  } else if (cleanPath === '/checkout') {
    page = <CheckoutPage />;
  } else if (cleanPath === '/contact') {
    page = <ContactPage />;
  } else if (cleanPath === '/privacy-policy') {
    page = <LegalPage type="privacy" />;
  } else if (cleanPath === '/terms') {
    page = <LegalPage type="terms" />;
  } else if (cleanPath === '/admin') {
    page = <AdminPage />;
  } else if (cleanPath === '/reset-password') {
    page = <ResetPasswordPage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF6F0] text-[#1C1714]">
      <RouteMetadataSync />
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <PageTransition routeKey={cleanPath}>{page}</PageTransition>
      </main>
      <Footer />
      <CartDrawer />
      <FloatingContactButton />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="never">
      <LanguageProvider>
        <StoreProvider>
          <AppRouter />
        </StoreProvider>
      </LanguageProvider>
    </MotionConfig>
  );
}
