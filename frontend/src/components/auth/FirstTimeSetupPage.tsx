import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../context/ThemeContext';
import { MedicalLogo } from '../common/MedicalLogo';
import { LanguageSelector } from '../common/LanguageSelector';
import {
  ShieldCheck,
  Lock,
  Mail,
  User,
  Phone,
  Eye,
  EyeOff,
  Sun,
  Moon,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
  Server,
  Building2,
  Clock,
  PhoneCall,
} from 'lucide-react';

interface FirstTimeSetupPageProps {
  onComplete: () => void;
}

export const FirstTimeSetupPage: React.FC<FirstTimeSetupPageProps> = ({ onComplete }) => {
  const { t } = useTranslation();
  const { isDark, toggleTheme } = useTheme();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [bootstrapToken, setBootstrapToken] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Password validation checks matching BootstrapSuperAdminDto
  const passwordChecks = useMemo(() => {
    return {
      minLength: password.length >= 12,
      hasUpper: /[A-Z]/.test(password),
      hasLower: /[a-z]/.test(password),
      hasNumber: /\d/.test(password),
      hasSpecial: /[^A-Za-z0-9]/.test(password),
      noWhitespace: password.length > 0 && !/^\s|\s$/.test(password),
      matchesConfirm: password.length > 0 && password === confirmPassword,
    };
  }, [password, confirmPassword]);

  const passwordScore = useMemo(() => {
    let score = 0;
    if (passwordChecks.minLength) score += 1;
    if (passwordChecks.hasUpper && passwordChecks.hasLower) score += 1;
    if (passwordChecks.hasNumber) score += 1;
    if (passwordChecks.hasSpecial) score += 1;
    return score;
  }, [passwordChecks]);

  const validate = (): boolean => {
    setErrorMessage('');
    if (!name.trim() || name.trim().length < 2) {
      setErrorMessage('Full Name is required (minimum 2 characters).');
      return false;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Please provide a valid institutional email address.');
      return false;
    }
    if (cleanEmail.endsWith('@demo.com')) {
      setErrorMessage('Demo domains (@demo.com) are prohibited. Please provide a real institutional domain.');
      return false;
    }
    if (password.length < 12) {
      setErrorMessage('Master Administrator password must be at least 12 characters long.');
      return false;
    }
    if (!passwordChecks.hasUpper || !passwordChecks.hasLower || !passwordChecks.hasNumber || !passwordChecks.hasSpecial) {
      setErrorMessage(
        'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character.',
      );
      return false;
    }
    if (/^\s|\s$/.test(password)) {
      setErrorMessage('Password must not contain leading or trailing whitespace.');
      return false;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please re-enter identical passwords.');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    setErrorMessage('');

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (bootstrapToken.trim()) {
        headers['x-bootstrap-token'] = bootstrapToken.trim();
      }

      const response = await fetch('/api/auth/bootstrap/super-admin', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          confirmPassword,
          phone: phone.trim() || undefined,
          bootstrapToken: bootstrapToken.trim() || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to initialize Super Administrator account.');
      }

      setSuccessMessage('Super Administrator created successfully! Preparing institutional login...');
      setTimeout(() => {
        onComplete();
      }, 1500);
    } catch (err: any) {
      setErrorMessage(err.message || 'An error occurred during initial configuration.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors duration-200">
      {/* 1. Clinical Header */}
      <header className="bg-sky-900 dark:bg-slate-900 text-slate-100 border-b border-sky-800 dark:border-slate-800 text-xs py-2 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 sm:gap-6 text-sky-100">
            <div className="flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-sky-400" />
              <span>
                System Provisioning: <strong className="text-white">Healthcare Management System</strong>
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              <span>PostgreSQL Production Store • Phase 2 Verified</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <LanguageSelector variant="topbar" />
            <button
              onClick={toggleTheme}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded text-sky-200 hover:text-white hover:bg-sky-800/60 dark:hover:bg-slate-800 transition text-xs"
              title={isDark ? t('common.lightTheme', 'Light Mode') : t('common.darkTheme', 'Dark Mode')}
              type="button"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isDark ? t('common.lightTheme', 'Light Mode') : t('common.darkTheme', 'Dark Mode')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* 2. Main Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-xl">
          {/* Card Wrapper */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200/80 dark:border-slate-800 overflow-hidden">
            {/* Header Banner */}
            <div className="bg-gradient-to-r from-sky-700 via-sky-800 to-indigo-900 p-6 text-white text-center relative overflow-hidden">
              <div className="absolute top-0 right-0 translate-x-4 -translate-y-4 w-32 h-32 bg-white/5 rounded-full blur-xl pointer-events-none" />
              <div className="flex justify-center mb-3">
                <div className="p-3 bg-white/10 backdrop-blur rounded-2xl border border-white/20 shadow-inner">
                  <ShieldCheck className="w-10 h-10 text-white" />
                </div>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                First-Time System Initialization
              </h1>
              <p className="text-xs sm:text-sm text-sky-100 mt-1.5 max-w-md mx-auto">
                No Super Administrator exists in the database. Please configure the primary institutional Super Administrator to govern the system.
              </p>
            </div>

            {/* Form Body */}
            <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
              {/* Status Alert if error */}
              {errorMessage && (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm text-rose-700 dark:text-rose-300">
                    <p className="font-semibold">Setup Error</p>
                    <p className="mt-0.5">{errorMessage}</p>
                  </div>
                </div>
              )}

              {/* Status Alert if success */}
              {successMessage && (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
                    <p className="font-semibold">Setup Completed</p>
                    <p className="mt-0.5">{successMessage}</p>
                  </div>
                </div>
              )}

              {/* Notice Box */}
              <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-900/40 flex items-start gap-2.5 text-xs text-sky-800 dark:text-sky-300">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
                <p>
                  This account will receive cross-facility <strong>super_admin</strong> authorization, with full institutional oversight and hospital governance capabilities.
                </p>
              </div>

              {/* Full Name */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Super Administrator Full Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Dr. Evelyn Vance or System Administrator"
                    required
                    disabled={isLoading || Boolean(successMessage)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent transition"
                  />
                </div>
              </div>

              {/* Institutional Email */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Institutional Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="e.g., superadmin@inboxhms.org"
                    required
                    disabled={isLoading || Boolean(successMessage)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent transition"
                  />
                </div>
              </div>

              {/* Phone (Optional) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Contact Phone Number <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g., +1 (555) 019-2834"
                    disabled={isLoading || Boolean(successMessage)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent transition"
                  />
                </div>
              </div>

              {/* Master Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Master Administrator Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 12 characters with upper, lower, digit, special symbol"
                    required
                    disabled={isLoading || Boolean(successMessage)}
                    className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Password Strength Indicator */}
                {password && (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex gap-1 h-1.5">
                      {[1, 2, 3, 4].map((step) => (
                        <div
                          key={step}
                          className={`flex-1 rounded-full transition-colors ${
                            passwordScore >= step
                              ? passwordScore <= 2
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                              : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      <span className={passwordChecks.minLength ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
                        • Min 12 characters
                      </span>
                      <span className={passwordChecks.hasUpper && passwordChecks.hasLower ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
                        • Upper & lowercase letters
                      </span>
                      <span className={passwordChecks.hasNumber ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
                        • 1 number (0-9)
                      </span>
                      <span className={passwordChecks.hasSpecial ? 'text-emerald-600 dark:text-emerald-400 font-medium' : ''}>
                        • 1 special symbol (!@#$...)
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm Master Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter identical password"
                    required
                    disabled={isLoading || Boolean(successMessage)}
                    className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-[11px] text-rose-500 mt-1 font-medium">
                    Passwords do not match.
                  </p>
                )}
              </div>

              {/* Bootstrap Authorization Secret */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Deployment Bootstrap Secret <span className="text-slate-400 font-normal">(Required if BOOTSTRAP_TOKEN configured)</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    value={bootstrapToken}
                    onChange={(e) => setBootstrapToken(e.target.value)}
                    placeholder="Enter deployment BOOTSTRAP_TOKEN"
                    disabled={isLoading || Boolean(successMessage)}
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent transition font-mono"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Controlled by the hosting infrastructure via the server-side <code className="font-mono text-sky-600 dark:text-sky-400">BOOTSTRAP_TOKEN</code> environment variable.
                </p>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading || Boolean(successMessage)}
                className="w-full py-3 px-4 rounded-xl text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-600 active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900 shadow-md shadow-sky-600/20 disabled:opacity-60 disabled:cursor-not-allowed transition flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Establishing Super Administrator...</span>
                  </>
                ) : successMessage ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Configured Successfully</span>
                  </>
                ) : (
                  <>
                    <span>Create Super Administrator & Initialize</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                Credentials are encrypted with <strong>bcrypt (10 rounds)</strong> and persisted in PostgreSQL.
              </p>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
};

