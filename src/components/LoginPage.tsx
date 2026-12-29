import React, { useState, useEffect } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import {
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  Mail,
  Lock,
  MapPin,
  LogOut,
  Loader2,
  ShieldCheck,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const {
    loginWithEmail,
    completeBootstrapForSignedInUser,
    sendPasswordReset,
    warmupAuth,
    logout,
    institutionProfile,
    needsBootstrapSetup,
    unregisteredEmailNotice,
    firebaseUserEmail,
    localBackupCount,
  } = useMadrasa();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminName, setAdminName] = useState('Sadar Mudarris / General Secretary');
  const [importLocalBackup, setImportLocalBackup] = useState<boolean>(localBackupCount > 0);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (localBackupCount > 0) {
      setImportLocalBackup(true);
    }
  }, [localBackupCount]);

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }

    setSubmitting(true);
    const res = await loginWithEmail(email, password);
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.message || 'Sign in failed.');
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!needsBootstrapSetup) return;
    setSubmitting(true);

    const res = await completeBootstrapForSignedInUser({ adminName, importLocalBackup });

    setSubmitting(false);
    if (!res.success) {
      setErrorMsg(res.message || 'Setup failed.');
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('Please enter your email address first.');
      return;
    }
    setSubmitting(true);
    const res = await sendPasswordReset(email);
    setSubmitting(false);
    if (res.success) {
      setInfoMsg(res.message);
    } else {
      setErrorMsg(res.message);
    }
  };

  const displayAddress = (institutionProfile.address || institutionProfile.place || '').trim();
  const displayRegNo = (institutionProfile.regNo || '3774').trim();

  return (
    <main
      onPointerDownCapture={warmupAuth}
      onFocusCapture={warmupAuth}
      className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-white select-none"
    >
      {/* Left 50% on Desktop / Rounded-Bottom Banner on Mobile: Deep Emerald Institutional Brand Panel */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#063B27] via-emerald-900 to-teal-900 text-white px-6 py-8 rounded-b-3xl lg:rounded-none sm:px-10 lg:px-14 flex flex-col items-center justify-center text-center min-h-[230px] lg:min-h-screen shadow-md lg:shadow-none">
        {/* Subtle low-opacity geometric arch & lattice overlay */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.07]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="arch-grid" width="96" height="96" patternUnits="userSpaceOnUse">
              <path
                d="M48 8 C70 8 84 26 84 48 L84 88 L12 88 L12 48 C12 26 26 8 48 8 Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <circle cx="48" cy="48" r="14" fill="none" stroke="currentColor" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#arch-grid)" />
        </svg>

        <div className="relative z-10 max-w-md w-full flex flex-col items-center">
          {/* Circular Madrasa Emblem */}
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-emerald-950/90 p-1.5 ring-2 ring-emerald-400/50 shadow-2xl mb-5 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src={institutionProfile.logoUrl || './icon-160.webp?v=4'}
              alt={institutionProfile.institutionName}
              width={96}
              height={96}
              fetchPriority="high"
              decoding="async"
              className="w-full h-full rounded-full object-cover"
            />
          </div>

          <h1 className="min-h-[3.5rem] flex items-center justify-center text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight uppercase text-white leading-snug">
            {institutionProfile.institutionName}
          </h1>

          <p className="mt-2.5 min-h-[1.5rem] text-xs sm:text-sm text-emerald-100 font-medium flex items-center justify-center gap-1.5 leading-relaxed">
            <MapPin className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>
              {displayAddress ? `${displayAddress} · ` : ''}Reg No: {displayRegNo}
            </span>
          </p>

          <div className="mt-5 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-950/60 text-emerald-200 border border-emerald-400/30 text-xs font-semibold tracking-wide">
            <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>{institutionProfile.subtitle || 'Monthly Fee Register & Ledger System'}</span>
          </div>
        </div>
      </section>

      {/* Right 50%: Clean White Spacious Sign-In Canvas */}
      <section className="bg-white flex items-center justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="w-full max-w-md min-h-[380px] flex flex-col justify-center space-y-6">
          <div>
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full mb-2">
              Portal Access
            </span>
            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              {needsBootstrapSetup ? 'Initial Portal Setup' : 'Welcome back'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {needsBootstrapSetup
                ? 'Confirm your Administrator name to finish setting up the cloud register.'
                : 'Sign in with your authorized Admin or Collector account.'}
            </p>
          </div>

          {unregisteredEmailNotice && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl space-y-2.5 text-xs">
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{unregisteredEmailNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="w-full py-2.5 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Out ({firebaseUserEmail})</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{infoMsg}</span>
            </div>
          )}

          {!unregisteredEmailNotice && !needsBootstrapSetup && (
            <form onSubmit={handleSignInSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="text-xs font-bold text-slate-700 block mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoFocus
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 focus:outline-none transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="text-xs font-bold text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer py-1 px-1"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[48px] pl-10 pr-12 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 focus:outline-none transition"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-slate-900 rounded-xl cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-sm tracking-wide shadow-sm transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>Sign In</span>
              </button>
            </form>
          )}

          {!unregisteredEmailNotice && needsBootstrapSetup && (
            <form onSubmit={handleSetupSubmit} className="space-y-4">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 leading-snug flex items-center justify-between gap-2">
                <span className="truncate font-semibold">{firebaseUserEmail}</span>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-900 underline cursor-pointer inline-flex items-center gap-1 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Switch</span>
                </button>
              </div>

              <div>
                <label htmlFor="admin-display-name" className="text-xs font-bold text-slate-700 block mb-1.5">
                  Admin Display Name
                </label>
                <input
                  id="admin-display-name"
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-600 focus:outline-none"
                />
              </div>

              {localBackupCount > 0 && (
                <label className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={importLocalBackup}
                    onChange={(e) => setImportLocalBackup(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-700"
                  />
                  <span className="text-xs text-emerald-950 font-semibold leading-snug">
                    Upload {localBackupCount} families from this browser
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] py-3 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-sm tracking-wide shadow-sm transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>Complete Setup</span>
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
};
