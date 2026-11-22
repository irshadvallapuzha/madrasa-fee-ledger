import React, { useState } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import {
  Building2,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  Shield,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login, resetAdminPasswordWithRecovery } = useMadrasa();

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Security recovery state (activated after 3 failed attempts)
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [recoveryMsg, setRecoveryMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!password.trim()) {
      setErrorMsg('Please enter your password.');
      return;
    }

    const success = login(username.trim().toLowerCase(), password.trim());
    if (!success) {
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);

      if (nextAttempts >= 3) {
        setShowRecovery(true);
        setErrorMsg('Incorrect credentials 3 times. Security recovery unlocked below.');
      } else {
        setErrorMsg(`Invalid username or password. (${3 - nextAttempts} attempt${3 - nextAttempts === 1 ? '' : 's'} remaining)`);
      }
    } else {
      setFailedAttempts(0);
      setShowRecovery(false);
    }
  };

  const handleRecoverySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryMsg(null);
    if (!recoveryCode.trim() || !newPassword.trim()) {
      setRecoveryMsg({ type: 'error', text: 'Please enter both the master code and new password.' });
      return;
    }

    const res = resetAdminPasswordWithRecovery(recoveryCode, newPassword);
    if (res.success) {
      setRecoveryMsg({ type: 'success', text: 'Password reset successfully! Now sign in with your new password.' });
      setUsername('admin');
      setPassword(newPassword);
      setShowRecovery(false);
      setFailedAttempts(0);
    } else {
      setRecoveryMsg({ type: 'error', text: res.message });
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 flex flex-col justify-between text-white p-4 sm:p-6 select-none">
      {/* Top Bar with Institutional Branding */}
      <div className="max-w-4xl w-full mx-auto flex items-center justify-between flex-shrink-0">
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

        <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-xs px-2.5 py-1 rounded-full font-bold">
          Reg No: 3774
        </span>
      </div>

      {/* Center Container: Clean Focused Login Card (No outer scroll) */}
      <div className="flex-1 flex items-center justify-center p-2">
        <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full overflow-hidden text-slate-800 border border-slate-800/80 animate-fadeIn flex flex-col">
          {/* Card Header */}
          <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-5 text-center border-b border-slate-800">
            <div className="w-11 h-11 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-2xl flex items-center justify-center mx-auto mb-2.5 shadow-md">
              <KeyRound className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-black font-serif uppercase tracking-tight text-white">
              Fee Register Portal
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Enter authorized credentials to sign in
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-4 text-xs">
            {errorMsg && (
              <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {recoveryMsg && (
              <div
                className={`p-2.5 border rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  recoveryMsg.type === 'success'
                    ? 'bg-teal-50 border-teal-300 text-teal-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {recoveryMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-teal-600 flex-shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
                )}
                <span>{recoveryMsg.text}</span>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleLoginSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Username:</label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Enter username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Password:</label>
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
                    title={showPassword ? 'Hide Password' : 'Show Password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Password Recovery Box (Only shown after 3 incorrect attempts) */}
              {showRecovery && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2 text-xs animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-emerald-700" />
                      Admin Security Recovery
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRecovery(false)}
                      className="text-emerald-800 hover:text-emerald-950 text-xs font-bold"
                    >
                      ✕
                    </button>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-tight">
                    Enter Madrasa Master Recovery Code (Reg No: <strong>3774</strong>) to set a new password:
                  </p>
                  <input
                    type="text"
                    placeholder="Master Recovery Code (3774)"
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-mono font-bold"
                  />
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      placeholder="New Admin Password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-2.5 py-1.5 pr-8 bg-white border border-emerald-300 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-700"
                    >
                      {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleRecoverySubmit}
                    className="w-full py-1.5 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold rounded-lg text-xs transition cursor-pointer"
                  >
                    Reset Admin Password
                  </button>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-black rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-emerald-950/20 transition cursor-pointer active:scale-[0.99]"
              >
                Sign In to Desk
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="text-center py-2 text-xs text-slate-500 flex-shrink-0">
        IRSHADUSWIBYAN MADRASA THEKKUMURI-3774 • Official Fee Register & Ledger System
      </div>
    </div>
  );
};
