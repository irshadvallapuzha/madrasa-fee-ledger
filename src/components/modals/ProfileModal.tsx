import React, { useState, useMemo } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { MONTH_NAMES } from '../../types';
import { formatCurrency, isEntryForCollector } from '../../utils/feeCalculator';
import { StaffProfileForm } from '../StaffProfileForm';
import { InstitutionProfileForm } from '../InstitutionProfileForm';
import {
  X,
  User,
  Building2,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Mail,
  Wallet,
} from 'lucide-react';

interface ProfileModalProps {
  isOpen: boolean;
  initialTab?: 'personal' | 'institution';
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  initialTab = 'personal',
  onClose,
}) => {
  const {
    isCloudAdmin,
    currentUser,
    staffProfile,
    firebaseUserEmail,
    ledgerEntries,
    selectedYear,
    selectedMonthIdx,
    changeMyCloudPassword,
    sendPasswordReset,
  } = useMadrasa();

  const [tab, setTab] = useState<'personal' | 'institution'>(
    isCloudAdmin ? initialTab : 'personal'
  );

  React.useEffect(() => {
    if (isOpen) {
      setTab(isCloudAdmin ? initialTab : 'personal');
    }
  }, [isOpen, initialTab, isCloudAdmin]);

  // Password Change state
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [passBusy, setPassBusy] = useState(false);
  const [passFeedback, setPassFeedback] = useState<{
    type: 'success' | 'error';
    msg: string;
  } | null>(null);

  const activeMonthName = MONTH_NAMES[selectedMonthIdx];

  const myStats = useMemo(() => {
    if (currentUser.role === 'admin') return null;
    const myEntries = ledgerEntries.filter((e) => isEntryForCollector(e, currentUser));
    const yearEntries = myEntries.filter((e) => e.year === selectedYear);
    const monthEntries = yearEntries.filter((e) =>
      e.collectionMonth.startsWith(activeMonthName)
    );
    return {
      yearTotal: yearEntries.reduce((s, e) => s + e.amount, 0),
      yearCount: yearEntries.length,
      monthTotal: monthEntries.reduce((s, e) => s + e.amount, 0),
      monthCount: monthEntries.length,
    };
  }, [ledgerEntries, currentUser, selectedYear, activeMonthName]);

  if (!isOpen) return null;

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassFeedback(null);
    if (!curPass || newPass.length < 6) {
      setPassFeedback({
        type: 'error',
        msg: 'Enter your current password and a new password of at least 6 characters.',
      });
      return;
    }
    if (newPass !== confirmPass) {
      setPassFeedback({
        type: 'error',
        msg: 'New password and confirmation do not match.',
      });
      return;
    }
    setPassBusy(true);
    const res = await changeMyCloudPassword(curPass, newPass);
    setPassBusy(false);
    setPassFeedback({
      type: res.success ? 'success' : 'error',
      msg: res.message,
    });
    if (res.success) {
      setCurPass('');
      setNewPass('');
      setConfirmPass('');
    }
  };

  const handleSendReset = async () => {
    if (!firebaseUserEmail) return;
    setPassFeedback(null);
    setPassBusy(true);
    const res = await sendPasswordReset(firebaseUserEmail);
    setPassBusy(false);
    setPassFeedback({
      type: res.success ? 'success' : 'error',
      msg: res.message,
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[88dvh] overflow-hidden border border-slate-200 animate-fadeIn text-xs">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-3.5 sm:p-4 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              {tab === 'institution' ? (
                <Building2 className="w-5 h-5" />
              ) : (
                <User className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">
                {isCloudAdmin ? 'Profile & Institution Settings' : 'My Profile & Account'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {staffProfile?.name || currentUser.name} • {firebaseUserEmail || currentUser.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Admin Sub-tabs */}
        {isCloudAdmin && (
          <div className="flex border-b border-slate-200 bg-slate-50 font-semibold flex-shrink-0">
            <button
              type="button"
              onClick={() => setTab('personal')}
              className={`flex-1 py-2.5 px-3 border-b-2 transition flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'personal'
                  ? 'border-blue-700 text-blue-800 bg-white font-bold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-4 h-4" />
              <span>My Profile &amp; Password</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('institution')}
              className={`flex-1 py-2.5 px-3 border-b-2 transition flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'institution'
                  ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Institution Profile &amp; Logo</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {tab === 'institution' && isCloudAdmin ? (
            <InstitutionProfileForm />
          ) : (
            <>
              {/* Quick Collection Summary for Collectors */}
              {myStats && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                    <span className="text-[10px] font-bold uppercase text-emerald-800 flex items-center gap-1">
                      <Wallet className="w-3 h-3" />
                      <span>My {selectedYear} Collection</span>
                    </span>
                    <div className="text-lg font-black text-slate-900 mt-1">
                      {formatCurrency(myStats.yearTotal)}
                    </div>
                    <span className="text-[10px] text-emerald-800">
                      {myStats.yearCount} receipts recorded
                    </span>
                  </div>
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                    <span className="text-[10px] font-bold uppercase text-blue-800 block">
                      My {activeMonthName} Collection
                    </span>
                    <div className="text-lg font-black text-slate-900 mt-1">
                      {formatCurrency(myStats.monthTotal)}
                    </div>
                    <span className="text-[10px] text-blue-800">
                      {myStats.monthCount} receipts in {activeMonthName}
                    </span>
                  </div>
                </div>
              )}

              <StaffProfileForm />

              {/* Change Cloud Password */}
              <form
                onSubmit={handlePasswordSubmit}
                className="p-3.5 sm:p-4 bg-white border border-slate-200 rounded-2xl space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 flex-wrap">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900 text-xs">
                    <KeyRound className="w-4 h-4 text-emerald-700" />
                    <span>Change My Login Password</span>
                  </div>
                  {firebaseUserEmail && (
                    <button
                      type="button"
                      disabled={passBusy}
                      onClick={handleSendReset}
                      className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Mail className="w-3 h-3" />
                      <span>Send Reset Email</span>
                    </button>
                  )}
                </div>

                {passFeedback && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                      passFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {passFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
                    )}
                    <span>{passFeedback.msg}</span>
                  </div>
                )}

                <input
                  type="password"
                  required
                  placeholder="Current Password"
                  value={curPass}
                  onChange={(e) => setCurPass(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="New Password (6+ chars)"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      className="w-full pl-2.5 pr-8 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      aria-label={showPass ? 'Hide new password' : 'Show new password'}
                      aria-pressed={showPass}
                      onClick={() => setShowPass(!showPass)}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-700"
                    >
                      {showPass ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder="Confirm New Password"
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={passBusy}
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  {passBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Update Password</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
