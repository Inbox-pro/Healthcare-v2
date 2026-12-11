import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { MedicalLogo } from '../common/MedicalLogo';
import { ForgotPasswordModal } from './ForgotPasswordModal';
import { LanguageSelector } from '../common/LanguageSelector';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Building2,
  ShieldCheck,
  Stethoscope,
  HeartPulse,
  Activity,
  Siren,
  PhoneCall,
  MapPin,
  Clock,
  AlertCircle,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem('inbox_hms_remembered_email') || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [selectedHospital, setSelectedHospital] = useState(() => {
    try {
      return localStorage.getItem('inbox_hms_selected_hospital') || 'main_center';
    } catch {
      return 'main_center';
    }
  });
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return localStorage.getItem('inbox_hms_remember_me') === 'true';
    } catch {
      return false;
    }
  });
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const validate = () => {
    const errors: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedEmail) {
      errors.email = t('common.requiredField', 'Please enter your institutional email address.');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = t('common.invalidEmail', 'Please enter a valid email format (e.g., superadmin@hms-isolated.test).');
    }

    if (!trimmedPassword) {
      errors.password = t('auth.enterCurrentPassword', 'Please enter your account password.');
    } else if (trimmedPassword.length < 6) {
      errors.password = t('auth.passwordMinLength', 'Password must be at least 6 characters.');
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!validate()) {
      return;
    }

    setIsLoading(true);

    try {
      try {
        localStorage.setItem('inbox_hms_selected_hospital', selectedHospital);
        localStorage.setItem('inbox_hms_remember_me', String(rememberMe));
        if (rememberMe) {
          localStorage.setItem('inbox_hms_remembered_email', email.trim());
        } else {
          localStorage.removeItem('inbox_hms_remembered_email');
        }
      } catch {
        // Ignore storage errors
      }
      const result = await login(email.trim(), password.trim());
      if (!result.success) {
        setErrorMessage(
          result.error || t('auth.invalidCredentials', 'Authentication failed. Please verify your institutional email and password.')
        );
      }
    } catch (err: any) {
      setErrorMessage(err.message || t('errors.serverError', 'An unexpected error occurred during login.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors duration-200">
      {/* 1. Top Clinical Info Bar */}
      <header className="bg-sky-900 dark:bg-slate-900 text-slate-100 border-b border-sky-800 dark:border-slate-800 text-xs py-2 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2">
          {/* Contact and Location */}
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 sm:gap-6 text-sky-100">
            <div className="flex items-center gap-1.5">
              <PhoneCall className="w-3.5 h-3.5 text-sky-400" />
              <span>
                Emergency 24/7: <strong className="text-white">+012 3456 789</strong>
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              <span>Mon - Fri: 8:00 AM - 8:00 PM | Trauma Center 24/7</span>
            </div>
            <div className="hidden lg:flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              <span>One Canada Square, Canary Wharf, London</span>
            </div>
          </div>

          {/* Right Header Controls: Language Selector, Mode Toggle & Security Badge */}
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-emerald-300 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              Secure Clinical Port (JWT + TLS)
            </span>

            {/* Language Selector */}
            <LanguageSelector variant="topbar" />

            {/* Dark / Light Mode Switcher */}
            <button
              onClick={toggleTheme}
              id="login-theme-toggle"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-sky-800/80 hover:bg-sky-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-medium text-xs border border-sky-700/60 dark:border-slate-700 transition-all shadow-xs"
              title={isDark ? t('common.lightTheme', 'Switch to Light Mode') : t('common.darkTheme', 'Switch to Dark Mode')}
            >
              {isDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-sky-300" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* 2. Main Medical Body */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-10">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Column: Visual Showcase & Healthcare Feature Highlights */}
          <div className="lg:col-span-6 space-y-6">
            {/* Medical Logo and Title */}
            <div className="space-y-3">
              <MedicalLogo
                size="xl"
                variant="full"
                subtitle="Medical and Healthcare Enterprise Management System"
              />

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mt-4">
                Clinical Healthcare <br />
                <span className="text-sky-600 dark:text-sky-400">Enterprise Workstation</span>
              </h1>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                Unified institutional healthcare management system integrating electronic medical records, emergency triage,
                bed telemetry, digital pharmacy, stat laboratory diagnostics, and hospital billing.
              </p>
            </div>

            {/* 4 Pillars from reference */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-start gap-3 hover:border-sky-400 dark:hover:border-sky-600 transition-all">
                <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex-shrink-0">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">Qualified Doctors</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Board-certified clinical specialists across medical disciplines.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-start gap-3 hover:border-sky-400 dark:hover:border-sky-600 transition-all">
                <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex-shrink-0">
                  <Siren className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">Emergency Services</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Level 1 Trauma Unit with 24/7 acute emergency care.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-start gap-3 hover:border-sky-400 dark:hover:border-sky-600 transition-all">
                <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex-shrink-0">
                  <HeartPulse className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">Inpatient Care</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Advanced ICU, OT modules, and patient telemetry.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-start gap-3 hover:border-sky-400 dark:hover:border-sky-600 transition-all">
                <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex-shrink-0">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">24/7 Diagnostics</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Automated pathology laboratory, radiology, and pharmacy.
                  </p>
                </div>
              </div>
            </div>

            {/* Production Architecture Security Notice */}
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/60 text-xs">
              <div className="p-2 rounded-lg bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 flex-shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <h4 className="font-bold text-sky-900 dark:text-sky-300">
                  Institutional Security &amp; Tenant Isolation
                </h4>
                <p className="text-[11px] text-sky-800/90 dark:text-sky-400/90 leading-relaxed">
                  All accounts are administratively provisioned. Authentication and permissions are validated server-side
                  via JWT session tokens and strict hospital tenant boundaries.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Real Authentication Login Card */}
          <div className="lg:col-span-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
              {/* Card Header */}
              <div className="px-6 py-5 bg-gradient-to-r from-sky-600 to-sky-700 dark:from-slate-900 dark:to-sky-950 text-white border-b border-sky-500 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold">{t('auth.login', 'Institutional Staff Login')}</h2>
                    <p className="text-xs text-sky-100 dark:text-slate-400">
                      {t('auth.signInSubtitle', 'Sign in with your verified healthcare credentials')}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-white/10 dark:bg-white/5 backdrop-blur-xs">
                    <Building2 className="w-5 h-5 text-sky-100" />
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-4">
                {errorMessage && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{errorMessage}</span>
                  </div>
                )}

                {/* Login Form */}
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Hospital Facility */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('common.hospital', 'Hospital Facility')}
                    </label>
                    <div className="relative">
                      <select
                        value={selectedHospital}
                        onChange={(e) => {
                          const next = e.target.value;
                          setSelectedHospital(next);
                          try {
                            localStorage.setItem('inbox_hms_selected_hospital', next);
                          } catch {
                            // Ignore storage errors
                          }
                        }}
                        className="w-full px-3 py-2 pl-9 rounded-lg bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                      >
                        <option value="main_center">Inbox General Hospital (HOSP-001)</option>
                        <option value="er_trauma">East Wing Acute Emergency &amp; Trauma Care</option>
                        <option value="outpatient_hub">Downtown Outpatient Care &amp; Pathology Hub</option>
                      </select>
                      <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    </div>
                  </div>

                  {/* Institutional Email Address */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('auth.emailLabel', 'Institutional Email Address')}
                    </label>
                    <div className="relative">
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                          if (errorMessage) setErrorMessage('');
                        }}
                        placeholder={t('auth.emailPlaceholder', 'e.g. superadmin@hms-isolated.test')}
                        className={`w-full px-3 py-2 pl-9 rounded-lg bg-slate-50 dark:bg-slate-850 border text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:outline-hidden ${
                          fieldErrors.email
                            ? 'border-rose-500 focus:ring-rose-500'
                            : 'border-slate-200 dark:border-slate-700 focus:ring-sky-500'
                        }`}
                        autoComplete="email"
                      />
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    </div>
                    {fieldErrors.email && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{fieldErrors.email}</span>
                      </p>
                    )}
                  </div>

                  {/* Password */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t('auth.passwordLabel', 'Password')}
                      </label>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setShowForgotPassword(true)}
                          id="btn-login-forgot-password"
                          className="text-[11px] text-sky-600 dark:text-sky-400 hover:underline font-medium"
                        >
                          {t('auth.forgotPassword', 'Forgot Password?')}
                        </button>
                        <span className="text-slate-300 dark:text-slate-700">&bull;</span>
                        <button
                          type="button"
                          onClick={() => setShowHelpModal(true)}
                          className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:underline"
                        >
                          {t('common.info', 'Need Help?')}
                        </button>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                          if (errorMessage) setErrorMessage('');
                        }}
                        placeholder={t('auth.passwordPlaceholder', 'Enter your password')}
                        className={`w-full px-3 py-2 pl-9 pr-9 rounded-lg bg-slate-50 dark:bg-slate-850 border text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:outline-hidden ${
                          fieldErrors.password
                            ? 'border-rose-500 focus:ring-rose-500'
                            : 'border-slate-200 dark:border-slate-700 focus:ring-sky-500'
                        }`}
                        autoComplete="current-password"
                      />
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1 font-medium">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        <span>{fieldErrors.password}</span>
                      </p>
                    )}
                  </div>

                  {/* Options */}
                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                      <span className="text-slate-600 dark:text-slate-400">{t('auth.rememberMe', 'Remember this terminal')}</span>
                    </label>
                    <span className="text-[11px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Auto-lock: 15 min
                    </span>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    id="btn-login-submit"
                    className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs sm:text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {isLoading ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <HeartPulse className="w-4 h-4" />
                        <span>{t('auth.signInBtn', 'Authenticate & Launch Workstation')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                {/* Security and Compliance Footer */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Role-Based Access Control • HIPAA Compliant Session</span>
                  </div>
                  <span>Enterprise Edition</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* 3. Hospital Helpdesk Modal */}
      {showHelpModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setShowHelpModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-xl shadow-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2.5 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
                <Stethoscope className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-sm">Hospital IT &amp; Security Helpdesk</h3>
                <p className="text-xs text-slate-500">24/7 internal clinical administration support</p>
              </div>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <p>
                All user accounts must be provisioned by a Hospital Administrator or Super Administrator.
                There is no self-registration.
              </p>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 space-y-1 text-slate-700 dark:text-slate-200">
                <p><strong>IT Security Office:</strong> Ground Floor, Administration Wing</p>
                <p><strong>Internal Extension:</strong> Ext. 4400 / 4401</p>
                <p><strong>Clinical Hotline:</strong> +012 3456 789 (Option 4)</p>
              </div>
              <p className="text-[11px] text-slate-400">
                All login attempts and session access are audited server-side for compliance.
              </p>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowHelpModal(false)}
                className="px-4 py-1.5 rounded-lg bg-sky-600 text-white font-medium text-xs hover:bg-sky-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Forgot Password Recovery Modal */}
      <ForgotPasswordModal
        isOpen={showForgotPassword}
        onClose={() => setShowForgotPassword(false)}
        defaultEmail={email}
      />
    </div>
  );
};
