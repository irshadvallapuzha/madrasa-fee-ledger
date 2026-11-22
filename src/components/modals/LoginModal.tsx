import React, { useState } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import {
  X,
  Shield,
  KeyRound,
  Eye,
  EyeOff,
  Check,
  ArrowRight,
  UserCheck,
  Save,
} from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose }) => {
  const { collectors, currentUser, switchUser, updateCollector, login } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';

  // State to hold editable usernames and passwords for each usthad (in Admin mode)
  const [usthadData, setUsthadData] = useState<
    Record<string, { username: string; password: string; showPass: boolean; saved: boolean }>
  >(() => {
    const map: Record<
      string,
      { username: string; password: string; showPass: boolean; saved: boolean }
    > = {};
    collectors.forEach((col) => {
      map[col.id] = {
        username: col.username,
        password: col.password || '123',
        showPass: false,
        saved: false,
      };
    });
    return map;
  });

  // Switch to admin password state (when logged in as Usthad)
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);

  if (!isOpen) return null;

  // Admin directly switches to an Usthad without asking for password
  const handleAdminSwitchToUsthad = (col: (typeof collectors)[0]) => {
    switchUser({
      id: col.id,
      name: col.name,
      role: 'usthad',
      username: col.username,
      assignedBook: col.receiptBook,
      collectorId: col.id,
    });
    onClose();
  };

  // Admin saves edited username/password for an Usthad
  const handleSaveUsthadCredentials = (colId: string) => {
    const data = usthadData[colId];
    if (!data) return;
    if (!data.username.trim() || !data.password.trim()) {
      alert('Username and password cannot be empty.');
      return;
    }

    updateCollector(colId, {
      username: data.username.trim().toLowerCase(),
      password: data.password.trim(),
    });

    setUsthadData((prev) => ({
      ...prev,
      [colId]: { ...prev[colId], saved: true },
    }));

    setTimeout(() => {
      setUsthadData((prev) => ({
        ...prev,
        [colId]: { ...prev[colId], saved: false },
      }));
    }, 2500);
  };

  // Usthad switching to Admin requires admin password
  const handleUsthadSwitchToAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    const ok = login('admin', adminPassInput.trim());
    if (ok) {
      onClose();
    } else {
      setAdminError('Invalid Admin password.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      {/* Constrained to max-h-[85vh] with flex-col so close button and header are always visible */}
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full flex flex-col max-h-[85vh] overflow-hidden border border-slate-200 animate-fadeIn text-xs">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-4 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">Access / Login Desk</h3>
              <p className="text-[11px] text-slate-400">
                Signed in as: <strong className="text-emerald-300">{currentUser.name}</strong>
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
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* SCENARIO 1: ADMIN IS SIGNED IN */}
          {isAdmin ? (
            <div className="space-y-3.5">
              <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl text-emerald-950 flex items-center justify-between">
                <div>
                  <span className="font-bold block text-xs">Admin Master Authority:</span>
                  <span className="text-[10px] text-emerald-800">
                    Click "Open Account" to switch to any Usthad instantly without password, or edit their credentials below.
                  </span>
                </div>
                <Shield className="w-5 h-5 text-emerald-700 flex-shrink-0 ml-2" />
              </div>

              <div className="space-y-3">
                <span className="font-bold text-slate-700 block uppercase tracking-wider text-[10px]">
                  Collectors Roster & Credentials:
                </span>

                {collectors.map((col) => {
                  const state = usthadData[col.id] || {
                    username: col.username,
                    password: col.password || '123',
                    showPass: false,
                    saved: false,
                  };

                  return (
                    <div
                      key={col.id}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 hover:border-emerald-300 transition"
                    >
                      {/* Name & Quick Switch */}
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-900 text-sm">{col.name}</span>
                          <span className="text-[10px] text-emerald-800 font-mono font-semibold ml-2 bg-emerald-100 px-1.5 py-0.5 rounded">
                            {col.receiptBook}
                          </span>
                        </div>

                        {/* Open as Usthad (No Password Asked) */}
                        <button
                          type="button"
                          onClick={() => handleAdminSwitchToUsthad(col)}
                          className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-xs flex items-center gap-1 cursor-pointer shadow-sm transition"
                          title="Open and collect fees as this Usthad directly without entering password"
                        >
                          <span>Open Account</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Editable Username & Password fields for Admin */}
                      <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200 text-xs">
                        <div>
                          <label className="text-[10px] font-bold text-slate-600 block mb-0.5">
                            Username:
                          </label>
                          <input
                            type="text"
                            value={state.username}
                            onChange={(e) =>
                              setUsthadData((prev) => ({
                                ...prev,
                                [col.id]: { ...state, username: e.target.value },
                              }))
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-slate-600 block mb-0.5">
                            Password:
                          </label>
                          <div className="relative">
                            <input
                              type={state.showPass ? 'text' : 'password'}
                              value={state.password}
                              onChange={(e) =>
                                setUsthadData((prev) => ({
                                  ...prev,
                                  [col.id]: { ...state, password: e.target.value },
                                }))
                              }
                              className="w-full pl-2 pr-7 py-1 bg-white border border-slate-300 rounded font-mono text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setUsthadData((prev) => ({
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
                      </div>

                      {/* Save Button */}
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => handleSaveUsthadCredentials(col.id)}
                          className={`px-2.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
                            state.saved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                          }`}
                        >
                          {state.saved ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Saved!</span>
                            </>
                          ) : (
                            <>
                              <Save className="w-3 h-3" />
                              <span>Save Credentials</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* SCENARIO 2: USTHAD IS SIGNED IN */
            <div className="space-y-4">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <span className="font-bold text-emerald-950 block text-xs">Active Usthad Session:</span>
                <span className="text-emerald-800 text-[11px]">
                  {currentUser.name} • {currentUser.assignedBook || 'Book'}
                </span>
              </div>

              {/* Switch to Other Usthad (1-click) */}
              <div className="space-y-1.5">
                <span className="font-bold text-slate-700 block uppercase tracking-wider text-[10px]">
                  Switch to Another Usthad:
                </span>
                {collectors
                  .filter((c) => c.id !== currentUser.id)
                  .map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => handleAdminSwitchToUsthad(col)}
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 text-left flex items-center justify-between transition cursor-pointer"
                    >
                      <div>
                        <div className="font-bold text-slate-800">{col.name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{col.receiptBook}</div>
                      </div>
                      <span className="text-[11px] text-teal-700 font-bold flex items-center gap-1">
                        Switch <ArrowRight className="w-3 h-3" />
                      </span>
                    </button>
                  ))}
              </div>

              {/* Switch back to Admin (Requires Admin Password) */}
              <form
                onSubmit={handleUsthadSwitchToAdmin}
                className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2.5"
              >
                <div className="flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-emerald-700" />
                  <span className="font-bold text-emerald-950">Switch to Admin Account:</span>
                </div>
                {adminError && (
                  <div className="p-1.5 bg-red-100 text-red-800 rounded text-[11px] font-semibold">
                    {adminError}
                  </div>
                )}
                <div>
                  <label className="text-[10px] font-bold text-emerald-900 block mb-0.5">
                    Enter Admin Password:
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Admin password"
                    value={adminPassInput}
                    onChange={(e) => setAdminPassInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded text-xs focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-sm transition"
                >
                  Authorize & Switch to Admin
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
