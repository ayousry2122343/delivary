import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useAuth } from '@/contexts/auth-context';
import { setLanguage } from '@/lib/i18n';

export default function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { sendOtp, verifyOtp, loading } = useAuth();

  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [error, setError] = useState('');

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!phone) return;
    setError('');
    try {
      await sendOtp(phone);
      setStep('otp');
    } catch {
      setError(t('common.error'));
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otp) return;
    setError('');
    const success = await verifyOtp(phone, otp);
    if (success) {
      navigate('/');
    } else {
      setError(t('auth.invalidOtp'));
    }
  }

  function goBack() {
    setStep('phone');
    setOtp('');
    setError('');
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-canvas px-4">
      <div className="rounded-2xl border border-line bg-surface shadow-2xl shadow-black/10 p-8 w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 bg-gradient-to-br from-brand-500 to-saffron rounded-2xl grid place-items-center text-white font-display font-extrabold text-3xl mx-auto mb-4">
            D
          </div>
          <h1 className="text-2xl font-display font-bold text-ink">{t('auth.welcome')}</h1>
          <p className="text-ink-soft text-sm mt-1">
            {step === 'phone'
              ? t('auth.loginSubtitle')
              : t('auth.otpSubtitle', { phone })}
          </p>
        </div>

        {step === 'phone' ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-ink mb-1">
                {t('auth.phone')}
              </label>
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+201234567890"
                className="w-full px-4 py-3 bg-surface-sunken border border-line rounded-xl text-base font-num tabular-nums text-ink focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
              />
            </div>

            {error && <p className="text-danger text-sm text-center">{error}</p>}

            <button
              type="submit"
              disabled={loading || !phone}
              className="w-full justify-center bg-brand-500 text-white font-semibold py-3 rounded-xl hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-brand-500/25"
            >
              {loading ? (
                <span className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                t('auth.sendOtp')
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-ink mb-1">
                {t('auth.otp')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                maxLength={6}
                className="w-full px-4 py-3 bg-surface-sunken border border-line rounded-xl text-center text-2xl tracking-[0.5em] font-num tabular-nums text-ink focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
              />
            </div>

            {error && <p className="text-danger text-sm text-center">{error}</p>}

            <button
              type="submit"
              disabled={loading || otp.length < 6}
              className="w-full justify-center bg-brand-500 text-white font-semibold py-3 rounded-xl hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg shadow-brand-500/25"
            >
              {loading ? (
                <span className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                t('auth.verifyOtp')
              )}
            </button>

            <button
              type="button"
              className="w-full flex items-center justify-center gap-1.5 text-sm text-ink-soft hover:text-brand-500 transition-colors"
              onClick={goBack}
            >
              <ArrowLeftIcon className="w-4 h-4 rtl:rotate-180" />
              {t('auth.editPhone')}
            </button>
          </form>
        )}
      </div>

      <button
        className="mt-6 text-ink-soft hover:text-brand-500 text-sm transition-colors"
        onClick={() => setLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
      >
        {i18n.language === 'ar' ? 'English' : 'العربية'}
      </button>
    </div>
  );
}
