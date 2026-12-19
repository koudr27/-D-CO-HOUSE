import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useStore } from '../context/StoreContext';

export function ResetPasswordPage() {
  const { lang, t } = useLanguage();
  const { navigate } = useStore();

  const [token, setToken] = useState<string>('');
  const [loadingSession, setLoadingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function checkToken() {
      // Look for token in query parameter or hash
      const searchParams = new URLSearchParams(window.location.search);
      let extractedToken = searchParams.get('token');

      if (!extractedToken && window.location.hash) {
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#\/?/, ''));
        extractedToken = hashParams.get('token');
      }

      if (!extractedToken) {
        if (!cancelled) {
          setLoadingSession(false);
          setHasRecoverySession(false);
          setSessionError(t.admin.resetPasswordPage.invalidSessionError);
        }
        return;
      }

      setToken(extractedToken);

      try {
        const res = await fetch('/api/admin/verify-reset-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: extractedToken }),
        });

        const data = await res.json();
        if (cancelled) return;

        if (res.ok && data.valid) {
          setHasRecoverySession(true);
          setSessionError(null);
        } else {
          setHasRecoverySession(false);
          setSessionError(data.error || t.admin.resetPasswordPage.invalidSessionError);
        }
      } catch (err) {
        if (!cancelled) {
          setHasRecoverySession(false);
          setSessionError(err instanceof Error ? err.message : t.admin.resetPasswordPage.invalidSessionError);
        }
      } finally {
        if (!cancelled) {
          setLoadingSession(false);
        }
      }
    }

    checkToken();

    return () => {
      cancelled = true;
    };
  }, [t.admin.resetPasswordPage.invalidSessionError]);

  const handleRequestResetEmail = async () => {
    setSendingEmail(true);
    setEmailStatus(null);
    try {
      const res = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'yt742628@gmail.com' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEmailStatus(data.error || 'فشل إرسال البريد');
        return;
      }
      setEmailStatus(t.admin.resetPasswordPage.emailSentMsg);
    } catch (err) {
      setEmailStatus(err instanceof Error ? err.message : 'Failed to send recovery email');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !hasRecoverySession || !token) return;

    setErrorMsg(null);
    setSuccessMsg(null);

    if (newPassword !== confirmPassword) {
      setErrorMsg(t.admin.changePassword.mismatchError);
      return;
    }

    const strongPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/;
    if (!strongPattern.test(newPassword)) {
      setErrorMsg(t.admin.changePassword.weakError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          newPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || t.admin.changePassword.unauthorizedError);
        return;
      }

      setSuccessMsg(t.admin.resetPasswordPage.successMsg);
      setTimeout(() => {
        navigate('/admin');
      }, 2000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.admin.changePassword.unauthorizedError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-white border border-[#E6DDD0] rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-[#F4ECE2] text-[#8E6345] flex items-center justify-center shrink-0">
            <KeyRound className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#1C1714]">
              {t.admin.resetPasswordPage.title}
            </h1>
            <p className="text-xs text-[#6B5E53]">{t.admin.resetPasswordPage.subtitle}</p>
          </div>
        </div>

        {loadingSession ? (
          <div className="py-12 text-center text-sm text-[#6B5E53]">
            {lang === 'ar' ? 'جاري التحقق من رمز الاستعادة...' : 'Vérification du jeton de récupération...'}
          </div>
        ) : !hasRecoverySession ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>{sessionError || t.admin.resetPasswordPage.invalidSessionError}</span>
            </div>

            <div className="pt-2 space-y-3">
              <p className="text-xs text-[#6B5E53]">
                {lang === 'ar'
                  ? 'هل تريد إرسال رابط استعادة جديد إلى بريد المدير (yt742628@gmail.com) باستخدام https://d-co-house.pages.dev/reset-password؟'
                  : 'Souhaitez-vous envoyer un nouveau lien de réinitialisation à l’e-mail administrateur (yt742628@gmail.com) ?'}
              </p>
              <button
                type="button"
                disabled={sendingEmail}
                onClick={() => void handleRequestResetEmail()}
                className="w-full h-11 rounded-full bg-[#8E6345] hover:bg-[#7A5339] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                {sendingEmail ? t.admin.changePassword.submittingBtn : t.admin.resetPasswordPage.requestEmailBtn}
              </button>
              {emailStatus && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs text-center">
                  {emailStatus}
                </div>
              )}
            </div>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="text-xs font-semibold text-[#8E6345] hover:underline cursor-pointer"
              >
                {lang === 'ar' ? 'العودة إلى تسجيل الدخول' : 'Retour à la connexion'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleUpdatePassword} className="space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#1C1714]">
                {t.admin.resetPasswordPage.newPassword} *
              </span>
              <div className="relative">
                <input
                  type={showNewPw ? 'text' : 'password'}
                  required
                  minLength={8}
                  dir="ltr"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 pe-10 text-sm focus:outline-none focus:border-[#8E6345]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((v) => !v)}
                  aria-label={showNewPw ? 'Hide' : 'Show'}
                  className="absolute inset-y-0 end-2.5 flex items-center text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
                >
                  {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <span className="block text-[11px] text-[#6B5E53]">{t.admin.changePassword.strengthHint}</span>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#1C1714]">
                {t.admin.resetPasswordPage.confirmPassword} *
              </span>
              <div className="relative">
                <input
                  type={showConfirmPw ? 'text' : 'password'}
                  required
                  minLength={8}
                  dir="ltr"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[#E6DDD0] bg-[#FAF6F0] px-3 pe-10 text-sm focus:outline-none focus:border-[#8E6345]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((v) => !v)}
                  aria-label={showConfirmPw ? 'Hide' : 'Show'}
                  className="absolute inset-y-0 end-2.5 flex items-center text-[#6B5E53] hover:text-[#1C1714] cursor-pointer"
                >
                  {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-full bg-[#8E6345] hover:bg-[#7A5339] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {submitting ? t.admin.changePassword.submittingBtn : t.admin.resetPasswordPage.submitBtn}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
