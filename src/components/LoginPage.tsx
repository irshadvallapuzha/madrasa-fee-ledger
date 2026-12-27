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
      className="min-h-screen w-full relative bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex items-center justify-center p-4 sm:p-6 select-none overflow-y-auto"
    >
      {/* Subtle ambient background accents */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-blue-500/10 blur-3xl" />
      </div>

      {/* Centered Attractive Institution & Sign In Card (explicit min-heights prevent CLS during font/branding hydration) */}
      <div className="relative z-10 w-full max-w-md min-h-[560px] flex flex-col bg-white rounded-3xl shadow-2xl shadow-black/50 overflow-hidden border border-emerald-400/20">
        {/* Top Accent Line */}
        <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 via-teal-400 to-blue-500 shrink-0" />

        {/* Institution Showcase Banner (Exact Website Branding & Photo) */}
        <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white px-6 pt-6 pb-5 min-h-[252px] flex flex-col items-center justify-center text-center border-b border-slate-800">
          {/* Rounded Institution Logo / Photo */}
          <div className="w-24 h-24 mx-auto rounded-full bg-slate-900/90 p-1 ring-2 ring-emerald-400/50 shadow-xl shadow-black/40 mb-3.5 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src={institutionProfile.logoUrl || './icon-160.webp?v=4'}
              alt={institutionProfile.institutionName}
              width={88}
              height={88}
              fetchPriority="high"
              decoding="async"
              className="w-full h-full rounded-full object-cover"
            />
          </div>

          <h1 className="min-h-[3.5rem] flex items-center justify-center text-lg sm:text-xl font-black font-serif tracking-wide uppercase text-white leading-snug">
            {institutionProfile.institutionName}
          </h1>

          <div className="mt-2 inline-flex items-center px-3 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 text-[11px] font-bold tracking-wide">
            Reg. No: {displayRegNo}
          </div>

          <p className="mt-2.5 min-h-[2.25rem] text-xs text-slate-300 font-medium flex items-center justify-center gap-1.5 leading-relaxed">
            {displayAddress && (
              <>
                <MapPin className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" aria-hidden="true" />
                <span>{displayAddress}</span>
              </>
            )}
          </p>
        </div>

        {/* Clean Sign In Form Area */}
        <div className="p-6 sm:p-7 space-y-4 text-xs text-slate-800 flex-1">
          <div className="text-center">
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
              {needsBootstrapSetup ? 'Initial Setup' : 'Sign In'}
            </h2>
          </div>

          {unregisteredEmailNotice && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl space-y-2.5 text-xs">
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{unregisteredEmailNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="w-full py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out ({firebaseUserEmail})</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {!unregisteredEmailNotice && !needsBootstrapSetup && (
            <form onSubmit={handleSignInSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="font-bold text-slate-700 block mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoFocus
                    placeholder="Enter your email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="font-bold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={handleForgotPassword}
                    className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer py-1 px-1"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-12 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-800 rounded-xl cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-emerald-950/25 transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Sign In</span>
              </button>
            </form>
          )}

          {!unregisteredEmailNotice && needsBootstrapSetup && (
            <form onSubmit={handleSetupSubmit} className="space-y-3">
              <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 leading-snug flex items-center justify-between gap-2">
                <span className="truncate font-medium">{firebaseUserEmail}</span>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="text-[11px] font-bold text-blue-700 hover:text-blue-900 underline cursor-pointer inline-flex items-center gap-1 flex-shrink-0"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Switch</span>
                </button>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Admin Display Name</label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {localBackupCount > 0 && (
                <label className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={importLocalBackup}
                    onChange={(e) => setImportLocalBackup(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-700"
                  />
                  <span className="text-[11px] text-emerald-950 font-semibold leading-snug">
                    Upload {localBackupCount} families from this browser
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow-lg transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Complete Setup</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
};
