import React, { useState } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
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
} from 'lucide-react';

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
    addCollector,
    updateCollector,
    deleteCollector,
    years,
    deleteYear,
    exportDataJSON,
    importDataJSON,
    resetToDefaultData,
    adminCredentials,
    updateAdminCredentials,
  } = useMadrasa();

  const [activeTab, setActiveTab] = useState<'fees' | 'collectors' | 'years' | 'backup' | 'security'>('fees');

  // Admin Security tab state
  const [adminUser, setAdminUser] = useState(adminCredentials.username);
  const [currentAdminPass, setCurrentAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [recoveryKey, setRecoveryKey] = useState(adminCredentials.recoveryCode);
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [securityStatus, setSecurityStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Usthad passwords state
  const [usthadPasswords, setUsthadPasswords] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    collectors.forEach((c) => {
      map[c.id] = c.password || '123';
    });
    return map;
  });

  // Fee rule edit state
  const [feeInputs, setFeeInputs] = useState<Record<number, { studentFee: number; mahalluFee: number }>>(() => {
    const init: Record<number, { studentFee: number; mahalluFee: number }> = {};
    feeRules.forEach((r) => {
      init[r.year] = { studentFee: r.studentFee, mahalluFee: r.mahalluFee };
    });
    return init;
  });

  // New Collector state
  const [newCollectorName, setNewCollectorName] = useState('');
  const [newCollectorUsername, setNewCollectorUsername] = useState('');
  const [newCollectorPassword, setNewCollectorPassword] = useState('123');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [newCollectorBook, setNewCollectorBook] = useState('Book #5');
  const [newCollectorReceipt, setNewCollectorReceipt] = useState<number>(1);
  const [newCollectorPhone, setNewCollectorPhone] = useState('');

  // Delete year confirmation state
  const [yearToDelete, setYearToDelete] = useState<number | null>(null);

  // JSON upload file
  const [importStatus, setImportStatus] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSaveFeeRule = (year: number) => {
    const values = feeInputs[year];
    if (values) {
      updateFeeRule(year, values.studentFee, values.mahalluFee);
      alert(`Fee rule for ${year} updated!`);
    }
  };

  const handleAddCollectorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectorName.trim() || !newCollectorUsername.trim()) return;

    addCollector({
      name: newCollectorName.trim(),
      username: newCollectorUsername.trim().toLowerCase(),
      password: newCollectorPassword.trim(),
      receiptBook: newCollectorBook.trim(),
      currentReceiptNo: Number(newCollectorReceipt) || 1,
      phone: newCollectorPhone.trim() || undefined,
    });

    setNewCollectorName('');
    setNewCollectorUsername('');
    alert('New collector added!');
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
          setImportStatus('Data successfully imported and updated!');
        } else {
          setImportStatus('Invalid JSON format or missing required fields.');
        }
      } catch (err) {
        setImportStatus('Error reading JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleUpdateAdminSecurity = (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityStatus(null);

    // If changing password, verify current password
    if (newAdminPass.trim()) {
      if (currentAdminPass.trim() !== adminCredentials.password) {
        setSecurityStatus({ type: 'error', msg: 'Current password does not match.' });
        return;
      }
      if (newAdminPass.trim() !== confirmAdminPass.trim()) {
        setSecurityStatus({ type: 'error', msg: 'New password and confirmation do not match.' });
        return;
      }
    }

    updateAdminCredentials({
      username: adminUser.trim() || 'admin',
      password: newAdminPass.trim() || adminCredentials.password,
      recoveryCode: recoveryKey.trim() || '3774',
    });

    setSecurityStatus({
      type: 'success',
      msg: 'Admin security settings and credentials updated successfully!',
    });
    setCurrentAdminPass('');
    setNewAdminPass('');
    setConfirmAdminPass('');
  };

  const handleUpdateUsthadPass = (colId: string) => {
    const newPass = usthadPasswords[colId];
    if (!newPass || !newPass.trim()) {
      alert('Password cannot be empty.');
      return;
    }
    updateCollector(colId, { password: newPass.trim() });
    alert('Usthad login password updated successfully!');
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
        <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-semibold flex-shrink-0">
          <button
            onClick={() => setActiveTab('fees')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'fees'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>Fee Rules</span>
          </button>
          <button
            onClick={() => setActiveTab('collectors')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'collectors'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Collectors</span>
          </button>
          <button
            onClick={() => setActiveTab('years')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'years'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Years</span>
          </button>
          <button
            onClick={() => setActiveTab('backup')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'backup'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Backup</span>
          </button>
          <button
            onClick={() => setActiveTab('security')}
            className={`flex-1 py-2.5 px-2 text-center border-b-2 transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'security'
                ? 'border-emerald-600 text-emerald-800 bg-white font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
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
                  • <strong>With Active Madrasa Students</strong>: Active Students × Student Fee (₹150).
                  <br />• <strong>Stopped / Without Students</strong>: Automatic fallback to Standard Mahallu Fee (₹100).
                </p>
              </div>

              <div className="space-y-2">
                {feeRules.map((rule) => {
                  const values = feeInputs[rule.year] || {
                    studentFee: rule.studentFee,
                    mahalluFee: rule.mahalluFee,
                  };

                  return (
                    <div
                      key={rule.year}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3"
                    >
                      <div className="font-mono font-bold text-sm text-slate-900">
                        Year {rule.year}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1">
                          <span className="text-slate-500 text-[11px]">Student Fee: ₹</span>
                          <input
                            type="number"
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

          {/* TAB 2: COLLECTORS USTHAD */}
          {activeTab === 'collectors' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <span className="font-bold text-slate-700 block">Staff Collectors & Assigned Books:</span>
                {collectors.map((col) => (
                  <div
                    key={col.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-slate-900 text-xs">{col.name}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                        <span className="bg-emerald-100 text-emerald-900 px-1.5 py-0.2 rounded font-semibold">
                          Username: {col.username}
                        </span>
                        <span>•</span>
                        <span className="font-mono text-slate-600">Password: {col.password || '123'}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Book No:</span>
                        <input
                          type="text"
                          value={col.receiptBook}
                          onChange={(e) =>
                            updateCollector(col.id, { receiptBook: e.target.value })
                          }
                          className="w-24 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-bold text-xs"
                        />
                      </div>

                      <div>
                        <span className="text-[10px] text-slate-400 block">Sheet #:</span>
                        <input
                          type="number"
                          value={col.currentReceiptNo}
                          onChange={(e) =>
                            updateCollector(col.id, { currentReceiptNo: Number(e.target.value) })
                          }
                          className="w-16 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-bold text-xs text-center text-emerald-900"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => deleteCollector(col.id)}
                        className="p-1 text-slate-400 hover:text-red-600 mt-3"
                        title="Delete Collector"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add New Collector Form */}
              <form
                onSubmit={handleAddCollectorSubmit}
                className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-2"
              >
                <div className="font-bold text-emerald-950 flex items-center gap-1">
                  <Plus className="w-4 h-4 text-emerald-700" />
                  <span>Register New Staff Collector:</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Usthad Name (e.g. AHMAD FAIZY)"
                    value={newCollectorName}
                    onChange={(e) => setNewCollectorName(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-emerald-300 rounded text-xs"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Login Username (e.g. ahmad)"
                    value={newCollectorUsername}
                    onChange={(e) => setNewCollectorUsername(e.target.value)}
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
                      placeholder="Password"
                      value={newCollectorPassword}
                      onChange={(e) => setNewCollectorPassword(e.target.value)}
                      className="w-full px-2.5 pr-7 py-1.5 bg-white border border-emerald-300 rounded text-xs"
                    />
                    <button
                      type="button"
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
                  className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-xs cursor-pointer"
                >
                  Add Collector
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

          {/* TAB 5: SECURITY & CREDENTIALS */}
          {activeTab === 'security' && (
            <div className="space-y-6">
              {/* Security Status Message */}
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

              {/* Admin Account Settings Form */}
              <form onSubmit={handleUpdateAdminSecurity} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3.5">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span className="font-bold text-slate-900 text-sm">
                    Admin Login Credentials & Recovery
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Admin Username:
                    </label>
                    <input
                      type="text"
                      required
                      value={adminUser}
                      onChange={(e) => setAdminUser(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Current Password (to verify):
                    </label>
                    <input
                      type="password"
                      placeholder="Enter current password"
                      value={currentAdminPass}
                      onChange={(e) => setCurrentAdminPass(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      New Admin Password:
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminPass ? 'text' : 'password'}
                        placeholder="Leave blank to keep unchanged"
                        value={newAdminPass}
                        onChange={(e) => setNewAdminPass(e.target.value)}
                        className="w-full px-3 pr-8 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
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
                      placeholder="Repeat new password"
                      value={confirmAdminPass}
                      onChange={(e) => setConfirmAdminPass(e.target.value)}
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                {/* Master Recovery Code */}
                <div className="pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700">
                      Master Recovery Code (Reg No / PIN):
                    </label>
                    <span className="text-[10px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-mono">
                      Current: {adminCredentials.recoveryCode}
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    value={recoveryKey}
                    onChange={(e) => setRecoveryKey(e.target.value)}
                    placeholder="e.g. 3774"
                    className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-emerald-950 focus:ring-1 focus:ring-emerald-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    This master code is used to recover the admin password if forgotten. By default, it is the Madrasa registration number: <strong>3774</strong>.
                  </p>
                </div>

                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-800 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow transition"
                >
                  Save Admin Credentials
                </button>
              </form>

              {/* Usthad Collector Passwords Management */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                  <KeyRound className="w-4 h-4 text-teal-700" />
                  <div>
                    <span className="font-bold text-slate-900 text-sm block">
                      Staff Collectors (Usthad) Passwords
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Admin can update each Usthad's login password below
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {collectors.map((col) => (
                    <div
                      key={col.id}
                      className="p-3 bg-white border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{col.name}</div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          Username: <strong className="text-emerald-800">{col.username}</strong> • {col.receiptBook}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={usthadPasswords[col.id] || ''}
                          onChange={(e) =>
                            setUsthadPasswords({
                              ...usthadPasswords,
                              [col.id]: e.target.value,
                            })
                          }
                          placeholder="Password"
                          className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono w-28 focus:ring-1 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateUsthadPass(col.id)}
                          className="px-3 py-1.5 bg-teal-800 hover:bg-teal-700 text-white font-bold rounded-lg text-xs transition cursor-pointer"
                        >
                          Update
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
