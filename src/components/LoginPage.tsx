import React, { useState, useEffect } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import {
  Building2,
  KeyRound,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Mail,
  Lock,
  UserPlus,
  LogOut,
  Loader2,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const {
    loginWithEmail,
    setupCloudAdmin,
    completeBootstrapForSignedInUser,
    sendPasswordReset,
    logout,
    needsBootstrapSetup,
    unregisteredEmailNotice,
    firebaseUserEmail,
    localBackupCount,
  } = useMadrasa();

  const [mode, setMode] = useState<'signin' | 'setup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminName, setAdminName] = useState('Sadar Mudarris / General Secretary');
  const [importLocalBackup, setImportLocalBackup] = useState<boolean>(localBackupCount > 0);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (needsBootstrapSetup) {
      setMode('setup');
    }
  }, [needsBootstrapSetup]);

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
    setSubmitting(true);

    const res = needsBootstrapSetup
      ? await completeBootstrapForSignedInUser({ adminName, importLocalBackup })
      : await setupCloudAdmin({
          email,
          password,
          adminName,
          importLocalBackup,
        });

    setSubmitting(false);
    if (!res.success) {
      setErrorMsg(res.message || 'Cloud setup failed.');
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('Enter your registered email address above first, then click Forgot Password.');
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

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex flex-col justify-between text-white p-4 sm:p-6 select-none overflow-y-auto">
      {/* Top Bar with Institutional Branding */}
      <div className="max-w-4xl w-full mx-auto flex items-center justify-between flex-shrink-0 gap-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-950/50">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-serif font-extrabold text-sm sm:text-base tracking-wide uppercase text-white">
              IRSHADUSWIBYAN MADRASA
            </h1>
            <span className="text-[11px] text-teal-300 font-medium">
              THEKKUMURI-3774 • MALAPPURAM DT
            </span>
          </div>
        </div>

        <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs px-2.5 py-1 rounded-full font-bold whitespace-nowrap">
          Cloud Sync • 3774
        </span>
      </div>

      {/* Center Card */}
      <div className="flex-1 flex items-center justify-center py-2">
        <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden text-slate-800 border border-slate-800/80 animate-fadeIn flex flex-col">
          {/* Card Header */}
          <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-3.5 sm:p-4 text-center border-b border-slate-800">
            <div className="w-9 h-9 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-xl flex items-center justify-center mx-auto mb-1.5 shadow-md">
              {mode === 'setup' ? (
                <Cloud className="w-5 h-5" />
              ) : (
                <KeyRound className="w-5 h-5" />
              )}
            </div>
            <h2 className="text-base sm:text-lg font-black font-serif uppercase tracking-tight text-white">
              {mode === 'setup' ? 'Cloud Database Setup' : 'Fee Register Cloud Portal'}
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {mode === 'setup'
                ? 'Initialize your master Admin account & sync across all devices'
                : 'Sign in with your Email & Password (synced live on PC & Mobile)'}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-3 text-xs">
            {/* Switch between Sign In & First-Time Setup */}
            {!unregisteredEmailNotice && !needsBootstrapSetup && (
              <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl font-bold text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-1.5 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    mode === 'signin'
                      ? 'bg-slate-900 text-emerald-400 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Staff / Admin Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('setup');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-1.5 rounded-lg transition cursor-pointer flex items-center justify-center gap-1.5 ${
                    mode === 'setup'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>First-Time Cloud Setup</span>
                </button>
              </div>
            )}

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

            {!unregisteredEmailNotice && mode === 'signin' && (
              <form onSubmit={handleSignInSubmit} className="space-y-3.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Email Address:</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      required
                      autoFocus
                      placeholder="irshaduswibyan3774@gmail.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700">Password:</label>
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="Enter password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-3 pr-9 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-emerald-950/20 transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Sign In to Cloud Ledger</span>
                </button>
              </form>
            )}

            {!unregisteredEmailNotice && mode === 'setup' && (
              <form onSubmit={handleSetupSubmit} className="space-y-2.5">
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 leading-snug space-y-1.5">
                  <div>
                    {needsBootstrapSetup
                      ? `Signed in as ${firebaseUserEmail}. Complete setup below to initialize the shared cloud register.`
                      : 'Use this only once on your very first setup to create the Master Admin email login.'}
                  </div>
                  {needsBootstrapSetup && (
                    <button
                      type="button"
                      onClick={() => logout()}
                      className="text-[11px] font-bold text-blue-700 hover:text-blue-900 underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Use another email (e.g. irshaduswibyan3774@gmail.com)</span>
                    </button>
                  )}
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-0.5">Admin Display Name:</label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                {!needsBootstrapSetup && (
                  <>
                    <div>
                      <label className="font-bold text-slate-700 block mb-0.5">Admin Email:</label>
                      <input
                        type="email"
                        required
                        placeholder="e.g. irshaduswibyan3774@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-0.5">
                        Create Password (min 6 characters):
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          placeholder="Minimum 6 characters"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full pl-3 pr-9 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {localBackupCount > 0 && (
                  <label className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={importLocalBackup}
                      onChange={(e) => setImportLocalBackup(e.target.checked)}
                      className="mt-0.5 rounded text-emerald-700"
                    />
                    <span className="text-[11px] text-emerald-950 font-semibold leading-snug">
                      Upload all <strong>{localBackupCount} saved families</strong> currently on this browser into Cloud Firestore automatically!
                    </span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow-lg transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Initialize Cloud Database & Sign In</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center py-2 text-xs text-slate-500 flex-shrink-0">
        IRSHADUSWIBYAN MADRASA THEKKUMURI-3774 • Cloud Firestore Live Sync Enabled
      </div>
    </div>
  );
};
