import React, { useState } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import {
  X,
  Shield,
  KeyRound,
  Eye,
  EyeOff,
  ArrowRight,
  Cloud,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Mail,
} from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
  const {
    collectors,
    currentUser,
    isCloudAdmin,
    switchUser,
    restoreAdminDeskView,
    linkCollectorLogin,
    sendPasswordReset,
    changeMyCloudPassword,
    firebaseUserEmail,
  } = useMadrasa();

  const isAdminView = currentUser.role === 'admin';

  // Inline cloud credential provisioning / replacement state per collector
  const [credInputs, setCredInputs] = useState<
    Record<string, { email: string; password: string; showPass: boolean }>
  >({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Self-service password change for signed-in Usthad/Collector
  const [selfCurPass, setSelfCurPass] = useState('');
  const [selfNewPass, setSelfNewPass] = useState('');
  const [selfConfirmPass, setSelfConfirmPass] = useState('');
  const [showSelfPass, setShowSelfPass] = useState(false);
  const [selfBusy, setSelfBusy] = useState(false);

  const handleSelfPasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!selfCurPass || selfNewPass.length < 6) {
      setFeedback({ type: 'error', text: 'Current password and a 6+ character new password are required.' });
      return;
    }
    if (selfNewPass !== selfConfirmPass) {
      setFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    setSelfBusy(true);
    const res = await changeMyCloudPassword(selfCurPass, selfNewPass);
    setSelfBusy(false);
    setFeedback({ type: res.success ? 'success' : 'error', text: res.message });
    if (res.success) {
      setSelfCurPass('');
      setSelfNewPass('');
      setSelfConfirmPass('');
    }
  };

  if (!isOpen) return null;

  const handleAdminSwitchToUsthad = (col: (typeof collectors)[0]) => {
    switchUser({
      id: col.id,
      name: col.name,
      role: 'usthad',
      username: col.email || col.username,
      email: col.email,
      uid: col.uid,
      assignedBook: col.receiptBook,
      collectorId: col.id,
      phone: col.phone,
      photoUrl: col.photoUrl ?? null,
    });
    onClose();
  };

  const handleCreateCollectorCloudLogin = async (colId: string) => {
    setFeedback(null);
    const input = credInputs[colId];
    if (!input?.email?.trim() || !input?.password || input.password.length < 6) {
      setFeedback({
        type: 'error',
        text: 'Enter a valid email and a password of at least 6 characters.',
      });
      return;
    }

    setBusyId(colId);
    const res = await linkCollectorLogin(colId, input.email.trim(), input.password);
    setBusyId(null);

    if (res.success) {
      setFeedback({ type: 'success', text: res.message });
      setEditingId(null);
      setCredInputs((prev) => ({
        ...prev,
        [colId]: { email: input.email.trim(), password: '', showPass: false },
      }));
    } else {
      setFeedback({ type: 'error', text: res.message });
    }
  };

  const handleSendResetEmail = async (colId: string, email: string) => {
    setFeedback(null);
    setBusyId(colId);
    const res = await sendPasswordReset(email);
    setBusyId(null);
    setFeedback({ type: res.success ? 'success' : 'error', text: res.message });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full flex flex-col max-h-[88dvh] overflow-hidden border border-slate-200 animate-fadeIn text-xs">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-4 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">Access / Staff Cloud Logins</h3>
              <p className="text-[11px] text-slate-400">
                Active Desk: <strong className="text-emerald-300">{currentUser.name}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {feedback && (
            <div
              className={`p-2.5 rounded-xl border font-semibold flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {isAdminView && isCloudAdmin ? (
            <div className="space-y-3.5">
              <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl text-emerald-950 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold block text-xs">Admin Master Authority:</span>
                  <span className="text-[10px] text-emerald-800">
                    Create Email/Password cloud logins so Usthads can sign in on their phones, or open an Usthad&apos;s receipt book here.
                  </span>
                </div>
                <Shield className="w-5 h-5 text-emerald-700 flex-shrink-0" />
              </div>

              <div className="space-y-3">
                <span className="font-bold text-slate-700 block uppercase tracking-wider text-[10px]">
                  Collectors Roster & Phone Cloud Logins:
                </span>

                {collectors.map((col) => {
                  const hasCloudLogin = Boolean(col.email && col.uid);
                  const isEditing = editingId === col.id;
                  const state = credInputs[col.id] || {
                    email: col.email || '',
                    password: '',
                    showPass: false,
                  };

                  return (
                    <div
                      key={col.id}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 hover:border-emerald-300 transition"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-slate-900 text-sm">{col.name}</span>
                          <span className="text-[10px] text-emerald-800 font-mono font-semibold ml-2 bg-emerald-100 px-1.5 py-0.5 rounded">
                            {col.receiptBook}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAdminSwitchToUsthad(col)}
                          className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-xs flex items-center gap-1 cursor-pointer shadow-sm transition flex-shrink-0"
                        >
                          <span>Open Desk</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {hasCloudLogin && (
                        <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between gap-2 flex-wrap text-[11px]">
                          <span className="text-emerald-800 font-semibold flex items-center gap-1">
                            <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Phone Login: {col.email}</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === col.id}
                              onClick={() => handleSendResetEmail(col.id, col.email!)}
                              className="px-2 py-0.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded font-bold text-[10px] cursor-pointer inline-flex items-center gap-1"
                            >
                              <Mail className="w-3 h-3" />
                              <span>Reset Email</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === col.id}
                              onClick={() => setEditingId(isEditing ? null : col.id)}
                              className="px-2 py-0.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded font-bold text-[10px] cursor-pointer"
                            >
                              {isEditing ? 'Cancel' : 'Change Login'}
                            </button>
                          </div>
                        </div>
                      )}

                      {(!hasCloudLogin || isEditing) && (
                        <div className="pt-2 border-t border-slate-200 space-y-2">
                          <span className="text-[10px] font-bold text-blue-800 block">
                            {hasCloudLogin
                              ? 'Assign New Email & Password (replaces old login):'
                              : 'Assign Email & Password for Phone Sign-In:'}
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="email"
                              placeholder="usthad@madrasa3774.com"
                              value={state.email}
                              onChange={(e) =>
                                setCredInputs((prev) => ({
                                  ...prev,
                                  [col.id]: { ...state, email: e.target.value },
                                }))
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                            />
                            <div className="relative">
                              <input
                                type={state.showPass ? 'text' : 'password'}
                                placeholder="New Password (6+ chars)"
                                value={state.password}
                                onChange={(e) =>
                                  setCredInputs((prev) => ({
                                    ...prev,
                                    [col.id]: { ...state, password: e.target.value },
                                  }))
                                }
                                className="w-full pl-2 pr-7 py-1 bg-white border border-slate-300 rounded font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                              />
                              <button
                                type="button"
                                aria-label={state.showPass ? 'Hide collector password' : 'Show collector password'}
                                aria-pressed={state.showPass}
                                onClick={() =>
                                  setCredInputs((prev) => ({
                                    ...prev,
                                    [col.id]: { ...state, showPass: !state.showPass },
                                  }))
                                }
                                className="absolute right-1.5 top-1.5 text-slate-400 hover:text-slate-700"
                              >
                                {state.showPass ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={busyId === col.id}
                              onClick={() => handleCreateCollectorCloudLogin(col.id)}
                              className="px-3 py-1 rounded bg-blue-700 hover:bg-blue-600 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              {busyId === col.id && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>
                                {hasCloudLogin ? 'Save New Phone Login' : 'Create Phone Cloud Login'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="font-bold text-emerald-950 block text-xs">Active Usthad Desk:</span>
                  <span className="text-emerald-800 text-[11px] block">
                    {currentUser.name} • {currentUser.assignedBook || 'Book'}
                  </span>
                  {firebaseUserEmail && (
                    <span className="font-mono text-[10px] text-emerald-900 block mt-0.5">
                      Signed-In Email: {firebaseUserEmail}
                    </span>
                  )}
                </div>
                {firebaseUserEmail && (
                  <button
                    type="button"
                    disabled={selfBusy}
                    onClick={() => handleSendResetEmail('self', firebaseUserEmail)}
                    className="px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-lg font-bold text-[10px] cursor-pointer inline-flex items-center gap-1"
                  >
                    <Mail className="w-3 h-3" />
                    <span>Send Reset Link</span>
                  </button>
                )}
              </div>

              {!isCloudAdmin && firebaseUserEmail && (
                <form
                  onSubmit={handleSelfPasswordUpdate}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5"
                >
                  <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 border-b border-slate-200 pb-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Change My Cloud Password</span>
                  </div>
                  <input
                    type="password"
                    required
                    placeholder="Current Password"
                    value={selfCurPass}
                    onChange={(e) => setSelfCurPass(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="relative">
                      <input
                        type={showSelfPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        placeholder="New Password (6+ chars)"
                        value={selfNewPass}
                        onChange={(e) => setSelfNewPass(e.target.value)}
                        className="w-full pl-2.5 pr-8 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                      />
                      <button
                        type="button"
                        aria-label={showSelfPass ? 'Hide new password' : 'Show new password'}
                        aria-pressed={showSelfPass}
                        onClick={() => setShowSelfPass(!showSelfPass)}
                        className="absolute right-2 top-2 text-slate-400 hover:text-slate-700"
                      >
                        {showSelfPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <input
                      type={showSelfPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Confirm New Password"
                      value={selfConfirmPass}
                      onChange={(e) => setSelfConfirmPass(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={selfBusy}
                    className="px-3.5 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer flex items-center gap-1.5"
                  >
                    {selfBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Update My Password</span>
                  </button>
                </form>
              )}

              {isCloudAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    restoreAdminDeskView();
                    onClose();
                  }}
                  className="w-full py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-bold rounded-xl text-xs cursor-pointer shadow flex items-center justify-center gap-2"
                >
                  <Shield className="w-4 h-4" />
                  <span>Return to Admin Desk</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
