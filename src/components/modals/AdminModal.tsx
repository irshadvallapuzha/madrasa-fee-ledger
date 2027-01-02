import React, { useState, useEffect, useMemo } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { StaffProfileDoc } from '../../types';
import { getFeeRuleForYear } from '../../utils/feeCalculator';
import {
  X,
  Settings,
  DollarSign,
  Users,
  Calendar,
  Database,
  Download,
  Plus,
  Trash2,
  AlertTriangle,
  Sparkles,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  CheckCircle2,
  GraduationCap,
  FileSpreadsheet,
  Upload,
  Cloud,
  Loader2,
  Mail,
  Building2,
  Copy,
  BookOpen,
  Search,
  Save,
} from 'lucide-react';
import { InstitutionProfileForm } from '../InstitutionProfileForm';
import { StaffProfileForm } from '../StaffProfileForm';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenNewYearWizard: () => void;
  onOpenStudentPromotion?: () => void;
  onExportCSV?: () => void;
  onOpenBulkImport?: () => void;
}

export const AdminModal: React.FC<AdminModalProps> = ({
  isOpen,
  onClose,
  onOpenNewYearWizard,
  onOpenStudentPromotion,
  onExportCSV,
  onOpenBulkImport,
}) => {
  const {
    feeRules,
    updateFeeRule,
    collectors,
    createCollectorWithLogin,
    linkCollectorLogin,
    updateCollector,
    deleteCollector,
    deleteYear,
    deleteYearsBefore,
    years,
    selectedYear,
    residents,
    getMemberSerialForYear,
    saveOpeningArrearsBatch,
    reorderYearSerialNumbers,
    copyYearStudents,
    exportDataJSON,
    importDataJSON,
    resetToDefaultData,
    firebaseUserEmail,
    staffProfile,
    changeMyCloudPassword,
    sendPasswordReset,
    createAdminWithLogin,
    listAdminProfiles,
    removeAdminProfile,
    localBackupCount,
    uploadLocalBackupToCloud,
  } = useMadrasa();

  const OFFICIAL_EMAIL_SUGGESTION = 'irshaduswibyan3774@gmail.com';
  const [activeTab, setActiveTab] = useState<'fees' | 'old_dues' | 'collectors' | 'years' | 'backup' | 'security' | 'profile'>('fees');

  // Pre-2025 Cleanup & Until-2025 Old Ledger Arrears Tab state
  const [confirmPre2025Delete, setConfirmPre2025Delete] = useState(false);
  const [pre2025CleanupMsg, setPre2025CleanupMsg] = useState<string | null>(null);
  const [oldDuesSearch, setOldDuesSearch] = useState('');
  const [oldDuesOnlyWithBalance, setOldDuesOnlyWithBalance] = useState(false);
  const [oldDuesPage, setOldDuesPage] = useState(1);
  const [oldDuesDrafts, setOldDuesDrafts] = useState<
    Record<
      string,
      {
        openingArrears: string;
        oldLedgerName: string;
        oldLedgerPageNo: string;
        oldLedgerOrderNo: string;
      }
    >
  >({});
  const [oldDuesDirtyIds, setOldDuesDirtyIds] = useState<Record<string, boolean>>({});
  const [oldDuesStatusMsg, setOldDuesStatusMsg] = useState<string | null>(null);

  // Admin Cloud Security tab state
  const [currentAdminPass, setCurrentAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [securityStatus, setSecurityStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [extraAdminName, setExtraAdminName] = useState('Irshaduswibyan Madrasa Admin');
  const [extraAdminEmail, setExtraAdminEmail] = useState('');
  const [extraAdminPass, setExtraAdminPass] = useState('');
  const [switchImmediately, setSwitchImmediately] = useState(true);
  const [adminProfiles, setAdminProfiles] = useState<StaffProfileDoc[]>([]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'security') return;
    const isUsingOfficial =
      (firebaseUserEmail || '').trim().toLowerCase() === OFFICIAL_EMAIL_SUGGESTION;
    setExtraAdminEmail((prev) => {
      if (isUsingOfficial && prev.toLowerCase() === OFFICIAL_EMAIL_SUGGESTION) return '';
      if (!isUsingOfficial && !prev) return OFFICIAL_EMAIL_SUGGESTION;
      return prev;
    });
    listAdminProfiles().then((list) => setAdminProfiles(list));
  }, [isOpen, activeTab, firebaseUserEmail]);

  // Per-collector cloud login linking state
  const [colLoginInputs, setColLoginInputs] = useState<
    Record<string, { email: string; password: string; currentPassword?: string }>
  >({});
  const [collectorBusyId, setCollectorBusyId] = useState<string | null>(null);
  const [editingCollectorId, setEditingCollectorId] = useState<string | null>(null);
  const [reorderStatusMsg, setReorderStatusMsg] = useState<string | null>(null);
  const [copyFromYear, setCopyFromYear] = useState<number>(() => {
    const maxYr = years.length > 0 ? Math.max(...years) : selectedYear;
    if (selectedYear < maxYr) return maxYr;
    return years.includes(selectedYear - 1) ? selectedYear - 1 : selectedYear;
  });
  const [copyToYear, setCopyToYear] = useState<number>(selectedYear);
  const [copyOnlyEmpty, setCopyOnlyEmpty] = useState<boolean>(true);
  const [copyYearStatusMsg, setCopyYearStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const maxYr = years.length > 0 ? Math.max(...years) : selectedYear;
    setCopyFromYear(
      selectedYear < maxYr ? maxYr : years.includes(selectedYear - 1) ? selectedYear - 1 : maxYr
    );
    setCopyToYear(selectedYear);
    setCopyYearStatusMsg(null);
    setConfirmPre2025Delete(false);
    setPre2025CleanupMsg(null);
  }, [isOpen, selectedYear, years]);

  useEffect(() => {
    if (!isOpen) return;
    const initDrafts: Record<
      string,
      {
        openingArrears: string;
        oldLedgerName: string;
        oldLedgerPageNo: string;
        oldLedgerOrderNo: string;
      }
    > = {};
    residents.forEach((r) => {
      initDrafts[r.id] = {
        openingArrears:
          r.openingArrears !== undefined && r.openingArrears !== null
            ? String(r.openingArrears)
            : '',
        oldLedgerName: r.oldLedgerName || '',
        oldLedgerPageNo: r.oldLedgerPageNo || '',
        oldLedgerOrderNo: r.oldLedgerOrderNo || '',
      };
    });
    setOldDuesDrafts(initDrafts);
    setOldDuesDirtyIds({});
    setOldDuesStatusMsg(null);
    setOldDuesPage(1);
  }, [isOpen, residents]);
  const [collectorStatusMsg, setCollectorStatusMsg] = useState<{
    type: 'success' | 'error';
    msg: string;
  } | null>(null);
  const [colBookDrafts, setColBookDrafts] = useState<
    Record<string, { book: string; sheet: string }>
  >({});

  useEffect(() => {
    setColBookDrafts((prev) => {
      const next: Record<string, { book: string; sheet: string }> = {};
      collectors.forEach((c) => {
        next[c.id] = prev[c.id] ?? {
          book: c.receiptBook,
          sheet: String(c.currentReceiptNo),
        };
      });
      return next;
    });
  }, [collectors]);

  useEffect(() => {
    const synced: Record<string, { book: string; sheet: string }> = {};
    collectors.forEach((c) => {
      synced[c.id] = {
        book: c.receiptBook,
        sheet: String(c.currentReceiptNo),
      };
    });
    setColBookDrafts(synced);
  }, [isOpen, collectors]);

  const commitCollectorBookAndSheet = (colId: string, originalBook: string, originalSheet: number) => {
    const draft = colBookDrafts[colId];
    if (!draft) return;
    const trimmedBook = draft.book.trim();
    const parsedSheet = Number(draft.sheet);
    const updates: Partial<{ receiptBook: string; currentReceiptNo: number }> = {};

    if (trimmedBook && trimmedBook !== originalBook) {
      updates.receiptBook = trimmedBook;
    }
    if (!isNaN(parsedSheet) && parsedSheet >= 0 && parsedSheet !== originalSheet) {
      updates.currentReceiptNo = Math.trunc(parsedSheet);
    }

    if (Object.keys(updates).length > 0) {
      updateCollector(colId, updates);
      if (updates.receiptBook) {
        setCollectorStatusMsg({
          type: 'success',
          msg: `Book No updated to "${updates.receiptBook}" across all panels, profiles, and reports!`,
        });
      }
    }
  };

  // Effective fee rules covering every configured calendar year
  const effectiveFeeRules = useMemo(() => {
    const allYears = Array.from(
      new Set<number>([...years, ...feeRules.map((r) => r.year)])
    ).sort((a, b) => a - b);
    return allYears.map((yr) => getFeeRuleForYear(yr, feeRules));
  }, [years, feeRules]);

  // Fee rule edit state (keeps in sync with Cloud Firestore settings)
  const [feeInputs, setFeeInputs] = useState<Record<number, { studentFee: number; mahalluFee: number }>>(() => {
    const init: Record<number, { studentFee: number; mahalluFee: number }> = {};
    effectiveFeeRules.forEach((r) => {
      init[r.year] = { studentFee: r.studentFee, mahalluFee: r.mahalluFee };
    });
    return init;
  });
  const [feeStatusMsg, setFeeStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<number, { studentFee: number; mahalluFee: number }> = {};
    effectiveFeeRules.forEach((r) => {
      next[r.year] = { studentFee: r.studentFee, mahalluFee: r.mahalluFee };
    });
    setFeeInputs(next);
  }, [effectiveFeeRules, isOpen]);

  // New Collector state (includes Email/Password for Cloud Login)
  const [newCollectorName, setNewCollectorName] = useState('');
  const [newCollectorEmail, setNewCollectorEmail] = useState('');
  const [newCollectorPassword, setNewCollectorPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [newCollectorBook, setNewCollectorBook] = useState('Book #5');
  const [newCollectorReceipt, setNewCollectorReceipt] = useState<number>(1);
  const [newCollectorPhone, setNewCollectorPhone] = useState('');
  const [addingCollector, setAddingCollector] = useState(false);

  // Delete year confirmation state
  const [yearToDelete, setYearToDelete] = useState<number | null>(null);

  // JSON upload / local sync state
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [uploadingLocal, setUploadingLocal] = useState(false);

  if (!isOpen) return null;

  const handleSaveFeeRule = (year: number) => {
    const values = feeInputs[year];
    if (!values) return;
    const nextStudent = Math.max(0, Number(values.studentFee) || 0);
    const nextMahallu = Math.max(0, Number(values.mahalluFee) || 0);
    updateFeeRule(year, nextStudent, nextMahallu);
    setFeeStatusMsg(
      `Saved ${year} fee rates to Cloud: Student ₹${nextStudent}/mo, Mahallu ₹${nextMahallu}/mo.`
    );
  };

  const handleAddCollectorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCollectorStatusMsg(null);
    if (!newCollectorName.trim() || !newCollectorEmail.trim() || newCollectorPassword.length < 6) {
      setCollectorStatusMsg({
        type: 'error',
        msg: 'Name, valid email, and password (minimum 6 characters) are required.',
      });
      return;
    }

    setAddingCollector(true);
    const res = await createCollectorWithLogin({
      name: newCollectorName.trim(),
      username: newCollectorEmail.trim().split('@')[0],
      email: newCollectorEmail.trim(),
      password: newCollectorPassword,
      receiptBook: newCollectorBook.trim(),
      currentReceiptNo: Number(newCollectorReceipt) || 1,
      phone: newCollectorPhone.trim() || undefined,
    });
    setAddingCollector(false);

    if (res.success) {
      setNewCollectorName('');
      setNewCollectorEmail('');
      setNewCollectorPassword('');
      setNewCollectorPhone('');
      setCollectorStatusMsg({ type: 'success', msg: res.message });
    } else {
      setCollectorStatusMsg({ type: 'error', msg: res.message });
    }
  };

  const handleDeleteYearConfirm = (year: number) => {
    const res = deleteYear(year);
    if (!res.success) {
      alert(res.message);
    } else {
      setYearToDelete(null);
      alert(`Year ${year} has been removed.`);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const ok = importDataJSON(text);
        if (ok) {
          setImportStatus('Data imported and syncing to Cloud Firestore across all devices!');
        } else {
          setImportStatus('Invalid JSON format or missing required fields.');
        }
      } catch (err) {
        setImportStatus('Error reading JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleUploadLocalDeviceBackup = async () => {
    setUploadingLocal(true);
    setImportStatus(null);
    const res = await uploadLocalBackupToCloud();
    setUploadingLocal(false);
    setImportStatus(res.message);
  };

  const handleUpdateAdminSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityStatus(null);

    if (!currentAdminPass.trim() || newAdminPass.length < 6) {
      setSecurityStatus({
        type: 'error',
        msg: 'Enter your current password and a new password (min 6 characters).',
      });
      return;
    }
    if (newAdminPass !== confirmAdminPass) {
      setSecurityStatus({ type: 'error', msg: 'New password and confirmation do not match.' });
      return;
    }

    setSecurityBusy(true);
    const res = await changeMyCloudPassword(currentAdminPass, newAdminPass);
    setSecurityBusy(false);

    if (res.success) {
      setSecurityStatus({ type: 'success', msg: res.message });
      setCurrentAdminPass('');
      setNewAdminPass('');
      setConfirmAdminPass('');
    } else {
      setSecurityStatus({ type: 'error', msg: res.message });
    }
  };

  const handleSendAdminResetEmail = async () => {
    if (!firebaseUserEmail) return;
    setSecurityBusy(true);
    const res = await sendPasswordReset(firebaseUserEmail);
    setSecurityBusy(false);
    setSecurityStatus({
      type: res.success ? 'success' : 'error',
      msg: res.message,
    });
  };

  const handleAddOfficialAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityStatus(null);
    if (!extraAdminEmail.trim() || extraAdminPass.length < 6) {
      setSecurityStatus({
        type: 'error',
        msg: 'Enter a valid email and password (minimum 6 characters).',
      });
      return;
    }
    setSecurityBusy(true);
    const res = await createAdminWithLogin({
      name: extraAdminName,
      email: extraAdminEmail,
      password: extraAdminPass,
      switchImmediately,
    });
    setSecurityBusy(false);
    setSecurityStatus({
      type: res.success ? 'success' : 'error',
      msg: res.message,
    });
    if (res.success) {
      setExtraAdminEmail('');
      setExtraAdminPass('');
      listAdminProfiles().then((list) => setAdminProfiles(list));
    }
  };

  const handleRemoveOldAdmin = async (uid: string, emailToRemove: string) => {
    if (
      !window.confirm(
        `Remove Cloud Admin login access for ${emailToRemove}? Keep at least your official Admin login active.`
      )
    ) {
      return;
    }
    setSecurityBusy(true);
    setSecurityStatus(null);
    const res = await removeAdminProfile(uid);
    setSecurityBusy(false);
    setSecurityStatus({
      type: res.success ? 'success' : 'error',
      msg: res.message,
    });
    if (res.success) {
      listAdminProfiles().then((list) => setAdminProfiles(list));
    }
  };

  const handleLinkCollectorCloudLogin = async (colId: string) => {
    setCollectorStatusMsg(null);
    const entry = colLoginInputs[colId];
    if (!entry?.email?.trim() || !entry?.password || entry.password.length < 6) {
      setCollectorStatusMsg({
        type: 'error',
        msg: 'Enter an email and password (minimum 6 characters) for the Usthad.',
      });
      return;
    }
    setCollectorBusyId(colId);
    const res = await linkCollectorLogin(
      colId,
      entry.email.trim(),
      entry.password,
      entry.currentPassword?.trim() || undefined
    );
    setCollectorBusyId(null);
    setCollectorStatusMsg({
      type: res.success ? 'success' : 'error',
      msg: res.message,
    });
    if (res.success) {
      setEditingCollectorId(null);
      setColLoginInputs((prev) => ({
        ...prev,
        [colId]: { email: entry.email.trim(), password: '', currentPassword: '' },
      }));
    }
  };

  const handleSendCollectorResetEmail = async (colId: string, email: string) => {
    setCollectorStatusMsg(null);
    setCollectorBusyId(colId);
    const res = await sendPasswordReset(email);
    setCollectorBusyId(null);
    setCollectorStatusMsg({
      type: res.success ? 'success' : 'error',
      msg: res.message,
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      {/* Strict screen bounding: max-h-[85vh] flex flex-col to never overflow screen */}
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[85vh] overflow-hidden border border-slate-200 animate-fadeIn text-xs">
        {/* Header (Always visible) */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-3.5 sm:p-4 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">Administration Panel</h3>
              <p className="text-[11px] text-slate-400">
                Fee Rules, Collectors Usthad, Years & System Backups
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

        {/* Tab Navigation (Always visible) */}
        <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-semibold flex-shrink-0 overflow-x-auto">
          <button
            onClick={() => setActiveTab('fees')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              activeTab === 'fees'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Fee Rules</span>
          </button>
          <button
            onClick={() => setActiveTab('old_dues')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              activeTab === 'old_dues'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Until-2025 Dues</span>
          </button>
          <button
            onClick={() => setActiveTab('collectors')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              activeTab === 'collectors'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Collectors</span>
          </button>
          <button
            onClick={() => setActiveTab('years')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              activeTab === 'years'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Years</span>
          </button>
          <button
            onClick={() => setActiveTab('backup')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              activeTab === 'backup'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Backup</span>
          </button>
          <button
            onClick={() => setActiveTab('profile')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              activeTab === 'profile'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>
          <button
            onClick={() => setActiveTab('security')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap ${
              activeTab === 'security'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Security</span>
          </button>
        </div>

        {/* Scrollable Tab Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 text-xs">
          {/* TAB 1: FEE RULES */}
          {activeTab === 'fees' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-emerald-900">
                <p className="font-semibold mb-1">Fee Rules Specification:</p>
                <p className="text-[11px] leading-relaxed">
                  • <strong>With Active Madrasa Students</strong>: Active Students × Student Fee (e.g. ₹150).
                  <br />• <strong>Stopped / Without Students</strong>: Automatic fallback to Standard Mahallu Fee (e.g. ₹100).
                </p>
              </div>

              {feeStatusMsg && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-900 font-semibold text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>{feeStatusMsg}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFeeStatusMsg(null)}
                    className="text-emerald-700 hover:text-emerald-950 cursor-pointer font-bold"
                    aria-label="Dismiss fee status"
                  >
                    ×
                  </button>
                </div>
              )}

              <div className="space-y-2">
                {effectiveFeeRules.map((rule) => {
                  const values = feeInputs[rule.year] || {
                    studentFee: rule.studentFee,
                    mahalluFee: rule.mahalluFee,
                  };

                  return (
                    <div
                      key={rule.year}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="font-mono font-bold text-sm text-slate-900">
                        Year {rule.year}
                      </div>

                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="flex items-center gap-1">
                          <span className="text-slate-500 text-[11px]">Student Fee: ₹</span>
                          <input
                            type="number"
                            min={0}
                            value={values.studentFee}
                            onChange={(e) =>
                              setFeeInputs({
                                ...feeInputs,
                                [rule.year]: {
                                  ...values,
                                  studentFee: Number(e.target.value),
                                },
                              })
                            }
                            className="w-16 px-2 py-1 bg-white border border-slate-300 rounded font-bold text-emerald-900 text-xs"
                          />
                        </div>

                        <div className="flex items-center gap-1">
                          <span className="text-slate-500 text-[11px]">Mahallu Fee: ₹</span>
                          <input
                            type="number"
                            min={0}
                            value={values.mahalluFee}
                            onChange={(e) =>
                              setFeeInputs({
                                ...feeInputs,
                                [rule.year]: {
                                  ...values,
                                  mahalluFee: Number(e.target.value),
                                },
                              })
                            }
                            className="w-16 px-2 py-1 bg-white border border-slate-300 rounded font-bold text-emerald-900 text-xs"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSaveFeeRule(rule.year)}
                          className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-semibold text-[11px] cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: UNTIL-2025 OLD LEDGER DUES */}
          {activeTab === 'old_dues' && (() => {
            const sortedMembers = [...residents].sort(
              (a, b) =>
                getMemberSerialForYear(a, selectedYear) -
                getMemberSerialForYear(b, selectedYear)
            );
            const filteredOldDuesMembers = sortedMembers.filter((r) => {
              const draft = oldDuesDrafts[r.id];
              const curAmt = Number(draft?.openingArrears ?? r.openingArrears ?? 0) || 0;
              if (oldDuesOnlyWithBalance && curAmt <= 0) return false;
              const q = oldDuesSearch.trim().toLowerCase();
              if (!q) return true;
              const sl = String(getMemberSerialForYear(r, selectedYear));
              return (
                sl === q ||
                r.permanentId.toLowerCase().includes(q) ||
                r.name.toLowerCase().includes(q) ||
                (r.englishName || '').toLowerCase().includes(q) ||
                (r.houseName || '').toLowerCase().includes(q) ||
                (draft?.oldLedgerName || r.oldLedgerName || '').toLowerCase().includes(q) ||
                (draft?.oldLedgerPageNo || r.oldLedgerPageNo || '').toLowerCase().includes(q)
              );
            });

            const PAGE_SIZE = 20;
            const totalPages = Math.max(1, Math.ceil(filteredOldDuesMembers.length / PAGE_SIZE));
            const safePage = Math.min(oldDuesPage, totalPages);
            const pageItems = filteredOldDuesMembers.slice(
              (safePage - 1) * PAGE_SIZE,
              safePage * PAGE_SIZE
            );

            const totalOldBalance = residents.reduce((sum, r) => {
              const d = oldDuesDrafts[r.id];
              const v = d ? Number(d.openingArrears || 0) : Number(r.openingArrears || 0);
              return sum + (Number.isNaN(v) ? 0 : Math.max(0, v));
            }, 0);
            const dirtyCount = Object.values(oldDuesDirtyIds).filter(Boolean).length;

            const updateOldDraftField = (
              resId: string,
              field: 'openingArrears' | 'oldLedgerName' | 'oldLedgerPageNo' | 'oldLedgerOrderNo',
              value: string
            ) => {
              setOldDuesDrafts((prev) => ({
                ...prev,
                [resId]: {
                  openingArrears: prev[resId]?.openingArrears ?? '',
                  oldLedgerName: prev[resId]?.oldLedgerName ?? '',
                  oldLedgerPageNo: prev[resId]?.oldLedgerPageNo ?? '',
                  oldLedgerOrderNo: prev[resId]?.oldLedgerOrderNo ?? '',
                  [field]: value,
                },
              }));
              setOldDuesDirtyIds((prev) => ({ ...prev, [resId]: true }));
            };

            const handleSaveAllOldDues = () => {
              const targetIds = Object.keys(oldDuesDirtyIds).filter((id) => oldDuesDirtyIds[id]);
              if (targetIds.length === 0) {
                setOldDuesStatusMsg('All Until-2025 entries are already saved.');
                return;
              }
              const payload = targetIds.map((resId) => {
                const d = oldDuesDrafts[resId];
                const amt =
                  d && d.openingArrears.trim() !== ''
                    ? Math.max(0, Number(d.openingArrears) || 0)
                    : undefined;
                return {
                  residentId: resId,
                  openingArrears: amt,
                  oldLedgerName: d?.oldLedgerName || undefined,
                  oldLedgerPageNo: d?.oldLedgerPageNo || undefined,
                  oldLedgerOrderNo: d?.oldLedgerOrderNo || undefined,
                };
              });
              const res = saveOpeningArrearsBatch(payload);
              setOldDuesDirtyIds({});
              setOldDuesStatusMsg(
                res.updatedCount > 0
                  ? `Saved Until-2025 dues & old ledger references for ${res.updatedCount} member(s) to Cloud.`
                  : 'No numeric or text changes detected to save.'
              );
            };

            return (
              <div className="space-y-4">
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <h4 className="font-bold text-xs text-amber-950 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-amber-700" aria-hidden="true" />
                      <span>Pre-2025 Physical Ledger Arrears (Total Until 2025)</span>
                    </h4>
                    <p className="text-[11px] text-amber-900 mt-0.5">
                      Enter total dues until 2025 for each member along with optional old ledger Name, Page No, and Order No on that page.
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-bold uppercase text-amber-800">Total Entered</div>
                    <div className="text-base font-extrabold text-amber-950 tabular-nums">
                      ₹{totalOldBalance.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                {oldDuesStatusMsg && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-900 font-semibold text-xs flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>{oldDuesStatusMsg}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOldDuesStatusMsg(null)}
                      aria-label="Dismiss old dues status"
                      className="text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                )}

                {/* Search & Save Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        type="text"
                        placeholder="Search Sl #, PF-ID, Name, Page No..."
                        value={oldDuesSearch}
                        onChange={(e) => {
                          setOldDuesSearch(e.target.value);
                          setOldDuesPage(1);
                        }}
                        className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-emerald-600"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={oldDuesOnlyWithBalance}
                        onChange={(e) => {
                          setOldDuesOnlyWithBalance(e.target.checked);
                          setOldDuesPage(1);
                        }}
                        className="rounded text-emerald-700"
                      />
                      <span>With Dues Only</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveAllOldDues}
                    className={`px-3.5 py-2 rounded-lg font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition ${
                      dirtyCount > 0
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow'
                        : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                    }`}
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {dirtyCount > 0
                        ? `Save ${dirtyCount} Updated Row(s)`
                        : 'Save Until-2025 Dues'}
                    </span>
                  </button>
                </div>

                {/* Desktop Inline Entry Table */}
                <div className="hidden md:block border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase">
                        <th className="py-2 px-2.5 w-24">Member</th>
                        <th className="py-2 px-2.5 w-28">Due Until 2025 (₹)</th>
                        <th className="py-2 px-2.5">Old Ledger Name (Opt)</th>
                        <th className="py-2 px-2.5 w-24">Page No (Opt)</th>
                        <th className="py-2 px-2.5 w-24">Order No (Opt)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pageItems.map((r) => {
                        const sl = getMemberSerialForYear(r, selectedYear);
                        const d = oldDuesDrafts[r.id] || {
                          openingArrears: '',
                          oldLedgerName: '',
                          oldLedgerPageNo: '',
                          oldLedgerOrderNo: '',
                        };
                        const isDirty = Boolean(oldDuesDirtyIds[r.id]);
                        return (
                          <tr key={r.id} className={isDirty ? 'bg-amber-50/40' : 'bg-white'}>
                            <td className="py-2 px-2.5">
                              <div className="font-bold text-slate-900 tabular-nums">
                                #{sl} · {r.permanentId}
                              </div>
                              <div className="font-malayalam font-semibold text-slate-800 truncate max-w-[160px]">
                                {r.name}
                              </div>
                            </td>
                            <td className="py-2 px-2.5">
                              <input
                                type="number"
                                min={0}
                                aria-label={`Dues until 2025 for ${r.name}`}
                                placeholder="0"
                                value={d.openingArrears}
                                onChange={(e) =>
                                  updateOldDraftField(r.id, 'openingArrears', e.target.value)
                                }
                                className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-bold tabular-nums text-slate-900"
                              />
                            </td>
                            <td className="py-2 px-2.5">
                              <input
                                type="text"
                                aria-label={`Old ledger name for ${r.name}`}
                                placeholder="Name in old book"
                                value={d.oldLedgerName}
                                onChange={(e) =>
                                  updateOldDraftField(r.id, 'oldLedgerName', e.target.value)
                                }
                                className="w-full px-2 py-1 bg-white border border-slate-300 rounded font-malayalam"
                              />
                            </td>
                            <td className="py-2 px-2.5">
                              <input
                                type="text"
                                aria-label={`Ledger page number for ${r.name}`}
                                placeholder="Page"
                                value={d.oldLedgerPageNo}
                                onChange={(e) =>
                                  updateOldDraftField(r.id, 'oldLedgerPageNo', e.target.value)
                                }
                                className="w-full px-2 py-1 bg-white border border-slate-300 rounded tabular-nums"
                              />
                            </td>
                            <td className="py-2 px-2.5">
                              <input
                                type="text"
                                aria-label={`Order number on page for ${r.name}`}
                                placeholder="Order"
                                value={d.oldLedgerOrderNo}
                                onChange={(e) =>
                                  updateOldDraftField(r.id, 'oldLedgerOrderNo', e.target.value)
                                }
                                className="w-full px-2 py-1 bg-white border border-slate-300 rounded tabular-nums"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards (Labels Above Inputs) */}
                <div className="md:hidden space-y-2.5">
                  {pageItems.map((r) => {
                    const sl = getMemberSerialForYear(r, selectedYear);
                    const d = oldDuesDrafts[r.id] || {
                      openingArrears: '',
                      oldLedgerName: '',
                      oldLedgerPageNo: '',
                      oldLedgerOrderNo: '',
                    };
                    return (
                      <div
                        key={r.id}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 tabular-nums">
                            #{sl} · {r.permanentId}
                          </span>
                          <span className="font-malayalam font-bold text-slate-900 truncate">
                            {r.name}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[11px] font-bold text-slate-700 block mb-0.5">
                              Due Until 2025 (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              placeholder="0"
                              value={d.openingArrears}
                              onChange={(e) =>
                                updateOldDraftField(r.id, 'openingArrears', e.target.value)
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-bold tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-700 block mb-0.5">
                              Old Ledger Name (Opt)
                            </label>
                            <input
                              type="text"
                              placeholder="Name in ledger"
                              value={d.oldLedgerName}
                              onChange={(e) =>
                                updateOldDraftField(r.id, 'oldLedgerName', e.target.value)
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-malayalam"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-700 block mb-0.5">
                              Page No (Opt)
                            </label>
                            <input
                              type="text"
                              placeholder="Page #"
                              value={d.oldLedgerPageNo}
                              onChange={(e) =>
                                updateOldDraftField(r.id, 'oldLedgerPageNo', e.target.value)
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-semibold text-slate-700 block mb-0.5">
                              Order No (Opt)
                            </label>
                            <input
                              type="text"
                              placeholder="Order #"
                              value={d.oldLedgerOrderNo}
                              onChange={(e) =>
                                updateOldDraftField(r.id, 'oldLedgerOrderNo', e.target.value)
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg tabular-nums"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-slate-600 font-medium tabular-nums">
                      Page {safePage} of {totalPages} ({filteredOldDuesMembers.length} members)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setOldDuesPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40 font-semibold cursor-pointer"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setOldDuesPage((p) => Math.min(totalPages, p + 1))}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-40 font-semibold cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* TAB 2: COLLECTORS USTHAD */}
          {activeTab === 'collectors' && (
            <div className="space-y-4">
              {collectorStatusMsg && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    collectorStatusMsg.type === 'success'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {collectorStatusMsg.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
                  )}
                  <span>{collectorStatusMsg.msg}</span>
                </div>
              )}

              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-[11px] text-blue-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-blue-700" />
                  <span>If a Collector forgets their Email or Password:</span>
                </div>
                <p className="text-slate-700 leading-relaxed">
                  Their active login email is always shown on their card below. Click <strong>Reset Password Email</strong> to send a reset link to their inbox, or click <strong>Change Login</strong> to assign a new Email &amp; Password directly (revoking the old login).
                </p>
              </div>

              <div className="space-y-2">
                <span className="font-bold text-slate-700 block">Staff Collectors, Books & Cloud Logins:</span>
                {collectors.map((col) => {
                  const hasCloud = Boolean(col.email && col.uid);
                  const isEditingLogin = editingCollectorId === col.id;
                  const loginInput = colLoginInputs[col.id] || { email: col.email || '', password: '' };
                  const bookDraft = colBookDrafts[col.id] || {
                    book: col.receiptBook,
                    sheet: String(col.currentReceiptNo),
                  };
                  const isBookDirty =
                    (bookDraft.book.trim() !== '' && bookDraft.book.trim() !== col.receiptBook) ||
                    (!isNaN(Number(bookDraft.sheet)) &&
                      Number(bookDraft.sheet) !== col.currentReceiptNo);

                  return (
                    <div
                      key={col.id}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <div className="font-bold text-slate-900 text-xs">{col.name}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5 flex-wrap">
                            {hasCloud ? (
                              <>
                                <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded font-semibold flex items-center gap-1">
                                  <Cloud className="w-3 h-3 text-emerald-700" />
                                  <span>Login: {col.email}</span>
                                </span>
                                <button
                                  type="button"
                                  disabled={collectorBusyId === col.id}
                                  onClick={() => handleSendCollectorResetEmail(col.id, col.email!)}
                                  className="px-2 py-0.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded font-bold text-[10px] cursor-pointer inline-flex items-center gap-1"
                                  title="Send password reset link to this collector's inbox"
                                >
                                  <Mail className="w-3 h-3" />
                                  <span>Reset Password Email</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={collectorBusyId === col.id}
                                  onClick={() =>
                                    setEditingCollectorId(isEditingLogin ? null : col.id)
                                  }
                                  className="px-2 py-0.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded font-bold text-[10px] cursor-pointer inline-flex items-center gap-1"
                                  title="Assign a new email and password if collector cannot access old email"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  <span>{isEditingLogin ? 'Cancel' : 'Change Login'}</span>
                                </button>
                              </>
                            ) : (
                              <span className="bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded font-semibold">
                                No Phone Cloud Login Yet
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-end gap-2 flex-wrap">
                          <div>
                            <span className="text-[10px] text-slate-400 block">Book No:</span>
                            <input
                              type="text"
                              value={bookDraft.book}
                              onChange={(e) => {
                                const val = e.target.value;
                                setColBookDrafts((prev) => ({
                                  ...prev,
                                  [col.id]: { ...bookDraft, book: val },
                                }));
                              }}
                              onBlur={() =>
                                commitCollectorBookAndSheet(
                                  col.id,
                                  col.receiptBook,
                                  col.currentReceiptNo
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitCollectorBookAndSheet(
                                    col.id,
                                    col.receiptBook,
                                    col.currentReceiptNo
                                  );
                                }
                              }}
                              className="w-24 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-bold text-xs"
                            />
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 block">Sheet #:</span>
                            <input
                              type="number"
                              value={bookDraft.sheet}
                              onChange={(e) => {
                                const val = e.target.value;
                                setColBookDrafts((prev) => ({
                                  ...prev,
                                  [col.id]: { ...bookDraft, sheet: val },
                                }));
                              }}
                              onBlur={() =>
                                commitCollectorBookAndSheet(
                                  col.id,
                                  col.receiptBook,
                                  col.currentReceiptNo
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitCollectorBookAndSheet(
                                    col.id,
                                    col.receiptBook,
                                    col.currentReceiptNo
                                  );
                                }
                              }}
                              className="w-16 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-bold text-xs text-center text-emerald-900"
                            />
                          </div>

                          {isBookDirty && (
                            <button
                              type="button"
                              onClick={() =>
                                commitCollectorBookAndSheet(
                                  col.id,
                                  col.receiptBook,
                                  col.currentReceiptNo
                                )
                              }
                              className="px-2 py-0.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded text-[11px] font-bold cursor-pointer"
                            >
                              Save
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => deleteCollector(col.id)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            title="Delete Collector"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {(!hasCloud || isEditingLogin) && (
                        <div className="pt-2 border-t border-slate-200 space-y-2">
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="email"
                              placeholder={
                                hasCloud
                                  ? 'Email (same email or new alias e.g. name+usthad@gmail.com)'
                                  : 'Phone login email (e.g. jafar@madrasa3774.com)'
                              }
                              value={loginInput.email}
                              onChange={(e) =>
                                setColLoginInputs((prev) => ({
                                  ...prev,
                                  [col.id]: { ...loginInput, email: e.target.value },
                                }))
                              }
                              className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs"
                            />
                            {hasCloud && (
                              <input
                                type="password"
                                placeholder="Current Pass (only to change same email)"
                                value={loginInput.currentPassword || ''}
                                onChange={(e) =>
                                  setColLoginInputs((prev) => ({
                                    ...prev,
                                    [col.id]: { ...loginInput, currentPassword: e.target.value },
                                  }))
                                }
                                className="w-full sm:w-44 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs"
                              />
                            )}
                            <input
                              type="password"
                              placeholder="New Password (6+ chars)"
                              value={loginInput.password}
                              onChange={(e) =>
                                setColLoginInputs((prev) => ({
                                  ...prev,
                                  [col.id]: { ...loginInput, password: e.target.value },
                                }))
                              }
                              className="w-full sm:w-36 px-2.5 py-1 bg-white border border-slate-300 rounded text-xs"
                            />
                            <button
                              type="button"
                              disabled={collectorBusyId === col.id}
                              onClick={() => handleLinkCollectorCloudLogin(col.id)}
                              className="px-3 py-1 bg-blue-700 hover:bg-blue-600 text-white font-bold rounded text-[11px] cursor-pointer flex items-center justify-center gap-1 flex-shrink-0"
                            >
                              {collectorBusyId === col.id && <Loader2 className="w-3 h-3 animate-spin" />}
                              <span>{hasCloud ? 'Save Login / Pass' : 'Create Cloud Login'}</span>
                            </button>
                          </div>
                          {hasCloud && (
                            <p className="text-[10px] text-slate-600 leading-snug">
                              Reset link comes from <span className="font-mono">noreply@madrasa-3774-ledger.firebaseapp.com</span> — check <strong>Spam / All Mail</strong>. Forgot current password? Use a Gmail alias like <span className="font-mono">irshadirshu094+usthad@gmail.com</span> (delivers to same Gmail) or reset/delete user in Firebase Console.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Add New Collector Form */}
              <form
                onSubmit={handleAddCollectorSubmit}
                className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-2.5"
              >
                <div className="font-bold text-emerald-950 flex items-center gap-1">
                  <Plus className="w-4 h-4 text-emerald-700" />
                  <span>Register New Staff Collector + Cloud Login:</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Usthad Name (e.g. AHMAD FAIZY)"
                    value={newCollectorName}
                    onChange={(e) => setNewCollectorName(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-emerald-300 rounded text-xs"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Login Email (e.g. ahmad@madrasa3774.com)"
                    value={newCollectorEmail}
                    onChange={(e) => setNewCollectorEmail(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-emerald-300 rounded text-xs"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Book No (e.g. Book #5)"
                    value={newCollectorBook}
                    onChange={(e) => setNewCollectorBook(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-emerald-300 rounded text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Start Sheet # (e.g. 1)"
                    value={newCollectorReceipt}
                    onChange={(e) => setNewCollectorReceipt(Number(e.target.value))}
                    className="px-2.5 py-1.5 bg-white border border-emerald-300 rounded text-xs"
                  />
                  <div className="relative">
                    <input
                      type={showAddPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Password (6+ chars)"
                      value={newCollectorPassword}
                      onChange={(e) => setNewCollectorPassword(e.target.value)}
                      className="w-full px-2.5 pr-7 py-1.5 bg-white border border-emerald-300 rounded text-xs"
                    />
                    <button
                      type="button"
                      aria-label={showAddPassword ? 'Hide collector password' : 'Show collector password'}
                      aria-pressed={showAddPassword}
                      onClick={() => setShowAddPassword(!showAddPassword)}
                      className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {showAddPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={addingCollector}
                  className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-xs cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {addingCollector && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Add Collector & Create Phone Cloud Login</span>
                </button>
              </form>
            </div>
          )}

          {/* TAB 3: CALENDAR YEARS */}
          {activeTab === 'years' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-xs">Create New Year with Member Review</h4>
                  <p className="text-[11px] text-emerald-900 mt-0.5">
                    Launch the guided wizard to adjust serial orders, insert new members, and review member transitions without altering past dues.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenNewYearWizard();
                  }}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow text-xs flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>New Year Wizard</span>
                </button>
              </div>

              {onOpenStudentPromotion && (
                <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-xs flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-emerald-800" />
                      <span>Annual Student Class Promotion</span>
                    </h4>
                    <p className="text-[11px] text-emerald-800 mt-0.5">
                      Advance studying students to their next standard (Class 1 &rarr; Class 2 ... Class 10 &rarr; Dars / Completed) with class-wise selection.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenStudentPromotion();
                    }}
                    className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg shadow text-xs flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>Promote Students</span>
                  </button>
                </div>
              )}

              {/* Copy Students Between Years (Isolated Per-Year Snapshots) */}
              <div className="bg-emerald-50/70 border border-emerald-200 p-3 rounded-xl text-slate-900 space-y-2.5">
                <div>
                  <h4 className="font-bold text-xs text-emerald-950 flex items-center gap-1.5">
                    <Copy className="w-4 h-4 text-emerald-700" />
                    <span>Copy Students Between Years (Saved Separately)</span>
                  </h4>
                  <p className="text-[11px] text-emerald-900 mt-0.5">
                    Copy student counts &amp; lists from one year (e.g. 2026) into another year (e.g. 2025 or 2027). Each year stores its own independent student snapshot, so removing a stopped student in 2027 will never erase 2025 or 2026 records.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-700">From:</span>
                    <select
                      aria-label="Copy students from year"
                      value={copyFromYear}
                      onChange={(e) => setCopyFromYear(Number(e.target.value))}
                      className="bg-white border border-emerald-300 rounded-lg px-2.5 py-1 font-bold text-slate-800"
                    >
                      {years.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>

                  <span className="font-bold text-slate-500">&rarr;</span>

                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-700">To Year:</span>
                    <select
                      aria-label="Copy students to year"
                      value={copyToYear}
                      onChange={(e) => setCopyToYear(Number(e.target.value))}
                      className="bg-white border border-emerald-300 rounded-lg px-2.5 py-1 font-bold text-slate-800"
                    >
                      {years.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer ml-1">
                    <input
                      type="checkbox"
                      checked={copyOnlyEmpty}
                      onChange={(e) => setCopyOnlyEmpty(e.target.checked)}
                      className="rounded text-emerald-700"
                    />
                    <span>
                      Keep families that already have named students in target year (auto-fills empty or placeholder Student 1/A entries)
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={copyFromYear === copyToYear}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Copy active students from Year ${copyFromYear} into Year ${copyToYear}?\n\n` +
                            `This saves Year ${copyToYear} separately without altering Year ${copyFromYear}.`
                        )
                      ) {
                        return;
                      }
                      const res = copyYearStudents(copyFromYear, copyToYear, {
                        onlyFillEmpty: copyOnlyEmpty,
                      });
                      setCopyYearStatusMsg(
                        res.updatedCount > 0
                          ? `Saved separate Year ${copyToYear} students for ${res.updatedCount} families copied from ${copyFromYear}.`
                          : `No changes needed (all target families already populated for ${copyToYear}).`
                      );
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold text-xs cursor-pointer transition ${
                      copyFromYear === copyToYear
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        : 'bg-emerald-700 hover:bg-emerald-600 text-white shadow-xs'
                    }`}
                  >
                    Copy &amp; Save Separately
                  </button>
                </div>

                {copyYearStatusMsg && (
                  <div className="px-2.5 py-1.5 bg-white border border-emerald-200 rounded-lg text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span>{copyYearStatusMsg}</span>
                  </div>
                )}
              </div>

              {/* Fix Serial Gaps / Re-order Sl # */}
              <div className="bg-blue-50/70 border border-blue-200 p-3 rounded-xl text-slate-900 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-xs text-slate-900">
                      Re-order Register Serial Numbers ({selectedYear})
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Fix skipped Sl numbers (for example after removing repeated/duplicate members) so all {residents.length} members run sequentially 1, 2, 3...
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Re-number all ${residents.length} members smoothly as 1, 2, 3... for Year ${selectedYear}?`
                        )
                      ) {
                        return;
                      }
                      const res = reorderYearSerialNumbers(selectedYear);
                      setReorderStatusMsg(
                        res.updatedCount > 0
                          ? `Re-ordered ${res.updatedCount} member Sl numbers cleanly (1 to ${residents.length}) for ${selectedYear}.`
                          : `All ${residents.length} members are already in sequential order (1 to ${residents.length}).`
                      );
                    }}
                    className="px-3.5 py-2 bg-blue-700 hover:bg-blue-600 text-white font-bold rounded-lg shadow text-xs flex-shrink-0 cursor-pointer"
                  >
                    Re-order Sl # (1, 2, 3...)
                  </button>
                </div>
                {reorderStatusMsg && (
                  <div className="px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span>{reorderStatusMsg}</span>
                  </div>
                )}
              </div>

              {/* Delete All Years Before 2025 Cleanup */}
              {(() => {
                const pre2025Years = years.filter((y) => y < 2025).sort((a, b) => a - b);
                return (
                  <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <h4 className="font-bold text-xs text-rose-950 flex items-center gap-1.5">
                          <Trash2 className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
                          <span>Delete Years Before 2025 (Keep 2025 Onward Only)</span>
                        </h4>
                        <p className="text-[11px] text-rose-900 mt-0.5 leading-relaxed">
                          {pre2025Years.length > 0
                            ? `Removes ${pre2025Years.join(', ')} registers and pre-2025 fee rules cleanly so the ledger starts from 2025. Your "Until-2025 Dues" balances and physical ledger page references stay safe.`
                            : 'No years before 2025 remain. Your ledger cleanly starts from 2025 onward ✓'}
                        </p>
                      </div>
                      {pre2025Years.length > 0 && !confirmPre2025Delete && (
                        <button
                          type="button"
                          onClick={() => setConfirmPre2025Delete(true)}
                          className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg text-xs shrink-0 cursor-pointer shadow-xs"
                        >
                          Delete Before 2025 ({pre2025Years.length})
                        </button>
                      )}
                    </div>

                    {confirmPre2025Delete && pre2025Years.length > 0 && (
                      <div className="p-3 bg-white border border-rose-300 rounded-xl space-y-2">
                        <div className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                          <span>
                            Confirm deleting {pre2025Years.join(', ')}? (2025+ &amp; Until-2025 Dues stay safe)
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              const res = deleteYearsBefore(2025);
                              setConfirmPre2025Delete(false);
                              if (res.success) {
                                setPre2025CleanupMsg(
                                  `Removed pre-2025 years (${res.removedYears.join(', ')}), cleaned ${res.updatedResidentsCount} member records and ${res.removedEntriesCount} old ledger rows. Until-2025 balances & 2025+ years are untouched.`
                                );
                              } else {
                                setPre2025CleanupMsg(res.message || 'Could not remove pre-2025 years.');
                              }
                            }}
                            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg text-xs cursor-pointer"
                          >
                            Yes, Delete Pre-2025 Years
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmPre2025Delete(false)}
                            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {pre2025CleanupMsg && (
                      <div className="px-2.5 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] font-semibold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                        <span>{pre2025CleanupMsg}</span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Registered Years List */}
              <div className="space-y-2">
                <span className="font-bold text-slate-700 block">Registered Calendar Years:</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {years.map((y) => (
                    <div
                      key={y}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between"
                    >
                      <span className="font-mono font-bold text-sm text-slate-800">
                        Year {y}
                      </span>
                      <button
                        type="button"
                        onClick={() => setYearToDelete(y)}
                        className="p-1 text-slate-400 hover:text-red-600 transition"
                        title={`Delete Year ${y}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Delete Year Confirmation Dialog */}
              {yearToDelete !== null && (
                <div className="p-4 bg-red-50 border border-red-300 rounded-xl space-y-2 animate-fadeIn">
                  <div className="flex items-center gap-2 text-red-900 font-bold text-xs">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    <span>Confirm Delete Year {yearToDelete}?</span>
                  </div>
                  <p className="text-xs text-red-800">
                    Are you sure you want to remove Year {yearToDelete}? Associated fee rules will be deleted. Historical member records remain safe.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleDeleteYearConfirm(yearToDelete)}
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg text-xs"
                    >
                      Yes, Remove Year {yearToDelete}
                    </button>
                    <button
                      type="button"
                      onClick={() => setYearToDelete(null)}
                      className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: BACKUP & RESTORE */}
          {activeTab === 'backup' && (
            <div className="space-y-4">
              {localBackupCount > 0 && (
                <div className="p-4 bg-blue-50 border border-blue-300 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="font-bold text-blue-950 text-sm flex items-center gap-1.5">
                      <Cloud className="w-4 h-4 text-blue-700" />
                      <span>Local PC Data Detected ({localBackupCount} Members)</span>
                    </span>
                    <p className="text-blue-800 text-xs mt-0.5">
                      Upload the bulk-imported members saved on this browser into Cloud Firestore so every phone receives them!
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={uploadingLocal}
                    onClick={handleUploadLocalDeviceBackup}
                    className="px-3.5 py-2 bg-blue-700 hover:bg-blue-600 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow cursor-pointer flex-shrink-0"
                  >
                    {uploadingLocal ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>Upload {localBackupCount} Members to Cloud</span>
                  </button>
                </div>
              )}

              {/* Bulk Member Excel / CSV Importer */}
              <div className="p-4 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-300 rounded-xl space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="font-bold text-emerald-950 text-sm flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-800" />
                      <span>Bulk Member Excel / CSV Import</span>
                    </span>
                    <p className="text-emerald-800 text-xs mt-0.5">
                      Migrate all your physical paper ledger records, members, phone numbers, and past paid months directly from an Excel spreadsheet.
                    </p>
                  </div>
                  {onOpenBulkImport && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBulkImport();
                      }}
                      className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs flex items-center gap-1.5 shadow cursor-pointer flex-shrink-0"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Open Bulk Importer</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-slate-800 block">Export Data Backup:</span>
                <p className="text-slate-500 text-[11px]">
                  Download full JSON backup of all members, permanent IDs, students, payments, and collectors.
                </p>
                <button
                  type="button"
                  onClick={exportDataJSON}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs cursor-pointer shadow"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Backup JSON</span>
                </button>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-slate-800 block">Import / Restore Data:</span>
                <p className="text-slate-500 text-[11px]">
                  Restore from a previously saved JSON backup file.
                </p>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleFileUpload}
                  className="text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-100 file:text-emerald-900 hover:file:bg-emerald-200"
                />
                {importStatus && (
                  <div className="text-xs font-semibold text-emerald-800 mt-1">
                    {importStatus}
                  </div>
                )}
              </div>

              <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-2">
                <span className="font-bold text-red-900 block">Reset Demo Seed Data:</span>
                <p className="text-red-700 text-[11px]">
                  Reset all entries back to the original seed dataset for "IRSHADUSWIBYAN MADRASA THEKKUMURI-3774".
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('Are you sure you want to restore default seed data? All custom records will be replaced.')) {
                      resetToDefaultData();
                      alert('Data reset to defaults!');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold text-xs cursor-pointer"
                >
                  <span>Reset to Original Seed Data</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 6: INSTITUTION & ADMIN PROFILE */}
          {activeTab === 'profile' && (
            <div className="space-y-4">
              <InstitutionProfileForm />
              <StaffProfileForm />
            </div>
          )}

          {/* TAB 5: SECURITY & CREDENTIALS */}
          {activeTab === 'security' && (
            <div className="space-y-3.5">
              {securityStatus && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    securityStatus.type === 'success'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {securityStatus.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
                  )}
                  <span>{securityStatus.msg}</span>
                </div>
              )}

              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-emerald-950 text-xs block">
                    Signed-In Cloud Admin Email:
                  </span>
                  <span className="font-mono font-bold text-sm text-emerald-800">
                    {firebaseUserEmail || 'Not available'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={securityBusy || !firebaseUserEmail}
                  onClick={handleSendAdminResetEmail}
                  className="px-3.5 py-2 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send Password Reset Email</span>
                </button>
              </div>

              {/* Add / Switch Official Institution Admin Login (Prominent at top) */}
              <form
                onSubmit={handleAddOfficialAdmin}
                className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl space-y-2.5"
              >
                <div className="flex items-center gap-2 pb-1.5 border-b border-blue-200">
                  <Plus className="w-4 h-4 text-blue-700" />
                  <div>
                    <span className="font-bold text-slate-900 text-sm block">
                      Add / Switch Official Admin Email Login
                    </span>
                    <span className="text-[10px] text-slate-600">
                      Switch your Master Admin &amp; Cloud Admin email (for example, to your official Madrasa email)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Admin Name"
                    value={extraAdminName}
                    onChange={(e) => setExtraAdminName(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg text-xs"
                  />
                  <input
                    type="email"
                    required
                    placeholder="irshaduswibyan3774@gmail.com"
                    value={extraAdminEmail}
                    onChange={(e) => setExtraAdminEmail(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg text-xs"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password (6+ chars)"
                    value={extraAdminPass}
                    onChange={(e) => setExtraAdminPass(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg text-xs"
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={switchImmediately}
                      onChange={(e) => setSwitchImmediately(e.target.checked)}
                      className="rounded text-blue-700"
                    />
                    <span>Switch session to this official Admin email immediately</span>
                  </label>

                  <button
                    type="submit"
                    disabled={securityBusy}
                    className="px-4 py-1.5 bg-blue-700 hover:bg-blue-600 text-white font-bold rounded-lg text-xs cursor-pointer shadow transition flex items-center justify-center gap-1.5"
                  >
                    {securityBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Switch Official Admin Email</span>
                  </button>
                </div>
              </form>

              {adminProfiles.length > 0 && (
                <div className="p-3 bg-white border border-slate-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                    <span className="font-bold text-slate-800 text-xs">
                      Registered Cloud Admin Emails ({adminProfiles.length})
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Switch first, then remove old personal email if desired
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {adminProfiles.map((adm) => {
                      const isCurrent = adm.uid === staffProfile?.uid;
                      return (
                        <div
                          key={adm.uid}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-slate-900 truncate block">
                              {adm.email}
                            </span>
                            <span className="text-[10px] text-slate-500 block truncate">
                              {adm.name}
                            </span>
                          </div>
                          {isCurrent ? (
                            <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 font-bold text-[10px] rounded flex-shrink-0">
                              Active Now
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={securityBusy}
                              onClick={() => handleRemoveOldAdmin(adm.uid, adm.email)}
                              className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-[10px] rounded cursor-pointer flex items-center gap-1 flex-shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove Access</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <form onSubmit={handleUpdateAdminSecurity} className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 pb-1.5 border-b border-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span className="font-bold text-slate-900 text-sm">
                    Change Admin Cloud Password
                  </span>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Current Password (to verify):
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Enter current password"
                    value={currentAdminPass}
                    onChange={(e) => setCurrentAdminPass(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      New Password (min 6 chars):
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPass ? 'text' : 'password'}
                        required
                        minLength={6}
                        placeholder="New password"
                        value={newAdminPass}
                        onChange={(e) => setNewAdminPass(e.target.value)}
                        className="w-full px-3 pr-8 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        aria-label={showAdminPass ? 'Hide new admin password' : 'Show new admin password'}
                        aria-pressed={showAdminPass}
                        onClick={() => setShowAdminPass(!showAdminPass)}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                      >
                        {showAdminPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Confirm New Password:
                    </label>
                    <input
                      type={showAdminPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Repeat new password"
                      value={confirmAdminPass}
                      onChange={(e) => setConfirmAdminPass(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={securityBusy}
                  className="px-4 py-1.5 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow transition flex items-center gap-1.5"
                >
                  {securityBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Update Cloud Password</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
