import React, { useState, useMemo, useEffect } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES, MONTH_SHORT_NAMES, Resident, Student, CLASSES_LIST } from '../types';
import {
  calculateMonthlyFee,
  calculateYearlySummary,
  formatCurrency,
} from '../utils/feeCalculator';
import { exportYearRegisterToCSV } from '../utils/exportUtils';
import {
  Search,
  CheckCircle2,
  Clock,
  Edit2,
  FileSpreadsheet,
  Users,
  Download,
  Zap,
  Receipt,
  Sparkles,
  GraduationCap,
  Lock,
  Unlock,
} from 'lucide-react';

const MADRASA_CLASSES = [
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
];

const getRandomClass = (): string => {
  return MADRASA_CLASSES[Math.floor(Math.random() * MADRASA_CLASSES.length)];
};

interface LedgerTableProps {
  onQuickPay: (resident: Resident) => void;
  onEditResident: (residentId: string) => void;
  onOpenReceipt: (paymentDetails: any, resident: Resident, monthName: string) => void;
}

export const LedgerTable: React.FC<LedgerTableProps> = ({
  onQuickPay,
  onEditResident,
  onOpenReceipt,
}) => {
  const {
    residents,
    selectedYear,
    selectedMonthIdx,
    feeRules,
    currentUser,
    getMemberSerialForYear,
    setSelectedResidentId,
    toggleMonthPaymentDirect,
    updateResident,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const [tableTab, setTableTab] = useState<'all' | 'entered' | 'pending' | 'matrix'>('all');
  const [tableSearch, setTableSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | 'STUDENT' | 'MAHALLU'>('ALL');

  // Mobile matrix view controls (Half-Year filter & Tap-to-mark toggle)
  const [matrixMobileHalf, setMatrixMobileHalf] = useState<'all' | 'h1' | 'h2'>('all');
  const [mobileMarkEnabled, setMobileMarkEnabled] = useState<boolean>(true);

  const displayMonths = useMemo(() => {
    return MONTH_SHORT_NAMES.map((mShort, idx) => ({ mShort, idx })).filter(
      ({ idx }) => {
        if (matrixMobileHalf === 'h1') return idx < 6;
        if (matrixMobileHalf === 'h2') return idx >= 6;
        return true;
      }
    );
  }, [matrixMobileHalf]);

  // Update students count in 12-month matrix (Assign names A, B, C... and random classes)
  const handleUpdateStudentCount = (resident: Resident, targetCount: number) => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const currentStudents = (resident.students || []).filter((s) => s.stoppedYear === null);
    const stoppedStudents = (resident.students || []).filter((s) => s.stoppedYear !== null);
    const updatedActive: Student[] = [];

    for (let i = 0; i < targetCount; i++) {
      const letter = letters[i] || `Std ${i + 1}`;
      const existing = currentStudents[i];
      updatedActive.push({
        id: existing?.id || `std_${resident.id}_${i + 1}_${Date.now()}`,
        name: letter,
        class: existing?.class && existing.class !== 'Class' ? existing.class : getRandomClass(),
        joinedYear: existing?.joinedYear || selectedYear,
        joinedMonthIdx: existing?.joinedMonthIdx ?? 0,
        stoppedYear: null,
        stoppedMonthIdx: null,
      });
    }

    updateResident(resident.id, {
      students: [...updatedActive, ...stoppedStudents],
    });
  };

  // Update specific student class in 12-month matrix
  const handleUpdateStudentClass = (resident: Resident, studentIndex: number, newClass: string) => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const updatedStudents = (resident.students || []).map((std, idx) => {
      if (idx === studentIndex) {
        return {
          ...std,
          name: letters[idx] || `Std ${idx + 1}`,
          class: newClass,
        };
      }
      return std;
    });

    updateResident(resident.id, {
      students: updatedStudents,
    });
  };

  // Auto-assign A, B, C... names & random classes to all residents for 2026 report
  const handleStandardizeAllStudentsFor2026 = () => {
    const confirmApply = window.confirm(
      `⚡ Standardize Students for 2026 Report:\n\n` +
      `This will update all active students across the register to letters (A, B, C...) and assign random classes (Class 1-10) to any unassigned students.\n\n` +
      `This will cleanly prepare your 2026 class report.\n\n` +
      `Do you want to proceed?`
    );
    if (!confirmApply) return;

    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    residents.forEach((res) => {
      if (res.students && res.students.length > 0) {
        const updatedStudents = res.students.map((std, idx) => ({
          ...std,
          name: letters[idx] || `Std ${idx + 1}`,
          class: std.class && std.class !== 'Class' ? std.class : getRandomClass(),
        }));
        updateResident(res.id, { students: updatedStudents });
      }
    });
  };

  const activeMonthName = MONTH_NAMES[selectedMonthIdx];
  const activeMonthKey = `${activeMonthName} ${selectedYear}`;

  // Filtered residents list
  const filteredData = useMemo(() => {
    return residents
      .slice()
      .sort((a, b) => {
        const slA = getMemberSerialForYear(a, selectedYear);
        const slB = getMemberSerialForYear(b, selectedYear);
        return slA - slB;
      })
      .filter((resident) => {
        // Tab filter (All, Entered Only, Pending Dues)
        const isPaidThisMonth = !!resident.months[activeMonthKey]?.paid;
        if (tableTab === 'entered' && !isPaidThisMonth) return false;
        if (tableTab === 'pending' && isPaidThisMonth) return false;

        // Tier filter
        const activeCalc = calculateMonthlyFee(resident, selectedYear, selectedMonthIdx, feeRules);
        if (tierFilter === 'STUDENT' && activeCalc.activeCount === 0) return false;
        if (tierFilter === 'MAHALLU' && activeCalc.activeCount > 0) return false;

        // Text search
        if (tableSearch.trim()) {
          const q = tableSearch.toLowerCase().trim();
          const sl = getMemberSerialForYear(resident, selectedYear).toString();
          const matchesSerial = sl.includes(q) || resident.permanentId.toLowerCase().includes(q);
          const matchesName = resident.name.toLowerCase().includes(q);
          const matchesEnglish = resident.englishName && resident.englishName.toLowerCase().includes(q);
          const matchesHouse = resident.houseName && resident.houseName.toLowerCase().includes(q);
          const matchesStudents = resident.students.some((s) => s.name.toLowerCase().includes(q));

          if (!matchesSerial && !matchesName && !matchesEnglish && !matchesHouse && !matchesStudents) {
            return false;
          }
        }

        return true;
      });
  }, [
    residents,
    tableTab,
    tierFilter,
    tableSearch,
    selectedYear,
    selectedMonthIdx,
    activeMonthKey,
    feeRules,
    getMemberSerialForYear,
  ]);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-12">
      {/* Table Toolbar with View Switcher Tabs */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/80">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* View Mode Tabs requested by user */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex max-w-full overflow-x-auto bg-slate-200/80 p-0.5 rounded-lg text-xs font-semibold whitespace-nowrap">
              <button
                type="button"
                onClick={() => setTableTab('all')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer ${
                  tableTab === 'all'
                    ? 'bg-slate-900 text-emerald-400 shadow-sm font-bold border border-slate-800'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All<span className="hidden sm:inline"> Residents</span> ({residents.length})
              </button>
              <button
                type="button"
                onClick={() => setTableTab('entered')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer ${
                  tableTab === 'entered'
                    ? 'bg-emerald-700 text-white shadow-sm font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Entered Only
              </button>
              <button
                type="button"
                onClick={() => setTableTab('pending')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer ${
                  tableTab === 'pending'
                    ? 'bg-rose-700 text-white shadow-sm font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pending Dues
              </button>
              <button
                type="button"
                onClick={() => setTableTab('matrix')}
                className={`inline-flex px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer items-center gap-1 ${
                  tableTab === 'matrix'
                    ? 'bg-slate-950 text-emerald-400 shadow-sm font-bold border border-slate-800'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="12-Month Matrix Register"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>12-Mo Matrix</span>
              </button>
            </div>

            <span className="text-xs text-slate-500 font-medium">
              Showing <span className="font-bold text-slate-800">{filteredData.length}</span> of {residents.length}
            </span>
          </div>

          {/* Search & Tier Filter */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search person by Name, Sl #, ID..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as any)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none font-medium"
            >
              <option value="ALL">All Categories</option>
              <option value="STUDENT">Madrasa Students</option>
              <option value="MAHALLU">Mahallu Only</option>
            </select>

            <button
              type="button"
              onClick={() =>
                exportYearRegisterToCSV({
                  residents,
                  year: selectedYear,
                  feeRules,
                  getMemberSerialForYear,
                })
              }
              className="px-2.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-blue-100 border border-blue-700/60 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              title="Download Excel / CSV Register"
            >
              <Download className="w-3.5 h-3.5 text-blue-300" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Render based on selected Tab: Standard Table vs 12-Month Matrix */}
      {tableTab !== 'matrix' ? (
        /* STANDARD REGISTER LEDGER TABLE */
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-slate-200 uppercase text-[11px] font-bold tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-3 px-4 w-28 text-emerald-400">Sl No & ID</th>
                <th className="py-3 px-4">Resident Name (Malayalam)</th>
                <th className="py-3 px-4">Students & Status</th>
                <th className="py-3 px-4 text-center">Active Count</th>
                <th className="py-3 px-4 text-right">Debit (Due ₹)</th>
                <th className="py-3 px-4 text-right">Credit (Paid ₹)</th>
                <th className="py-3 px-4 text-center">Status ({activeMonthName})</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredData.length > 0 ? (
                filteredData.map((resident) => {
                  const slNumber = getMemberSerialForYear(resident, selectedYear);
                  const monthlyCalc = calculateMonthlyFee(
                    resident,
                    selectedYear,
                    selectedMonthIdx,
                    feeRules
                  );
                  const monthPayment = resident.months[activeMonthKey];
                  const isPaid = !!monthPayment?.paid;
                  const paidAmount = isPaid ? monthPayment.amount : 0;
                  const dueAmount = isPaid
                    ? Math.max(0, monthlyCalc.fee - paidAmount)
                    : monthlyCalc.fee;

                  return (
                    <tr
                      key={resident.id}
                      className="hover:bg-slate-100/70 transition-colors group"
                    >
                      {/* Sl No & Permanent ID */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-extrabold text-slate-900 font-mono text-sm">
                          #{slNumber}
                        </div>
                        <div className="text-[10px] text-slate-600 font-mono bg-slate-100 inline-block px-1.5 py-0.2 rounded mt-0.5 border border-slate-200">
                          {resident.permanentId}
                        </div>
                      </td>

                      {/* Resident Name (Malayalam & English) */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 font-malayalam text-sm">
                          {resident.name}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                          {resident.englishName && <span>{resident.englishName}</span>}
                          {resident.houseName && (
                            <>
                              <span>•</span>
                              <span>{resident.houseName}</span>
                            </>
                          )}
                        </div>
                        {resident.successions && resident.successions.length > 0 && (
                          <span className="inline-block mt-0.5 text-[10px] bg-blue-50 text-blue-900 px-1.5 py-0.2 rounded font-semibold border border-blue-200">
                            {resident.successions[0].relation}
                          </span>
                        )}
                      </td>

                      {/* Enrolled Students & Stopped tags */}
                      <td className="py-3.5 px-4 max-w-xs">
                        {resident.students.length > 0 ? (
                          <div className="space-y-0.5">
                            {resident.students.map((std) => {
                              const isStopped =
                                std.stoppedYear !== null && std.stoppedMonthIdx !== null;
                              return (
                                <div
                                  key={std.id}
                                  className="text-[11px] flex items-center gap-1.5"
                                >
                                  <span
                                    className={`font-medium ${
                                      isStopped
                                        ? 'line-through text-slate-400'
                                        : 'text-slate-800'
                                    }`}
                                  >
                                    {std.name}
                                  </span>
                                  <span className="bg-slate-100 text-slate-600 text-[10px] px-1 py-0.2 rounded border border-slate-200">
                                    {std.class}
                                  </span>
                                  {isStopped && (
                                    <span className="bg-slate-100 text-slate-700 text-[9px] px-1 py-0.2 rounded font-semibold border border-slate-300">
                                      Stopped {MONTH_SHORT_NAMES[std.stoppedMonthIdx ?? 0]} '{std.stoppedYear?.toString().slice(2)}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            Mahallu Tier (No active students)
                          </span>
                        )}
                      </td>

                      {/* Active Count */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                            monthlyCalc.activeCount > 0
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {monthlyCalc.activeCount > 0
                            ? `${monthlyCalc.activeCount} Studying`
                            : '0 (Mahallu)'}
                        </span>
                      </td>

                      {/* Debit (Due ₹) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-rose-700">
                        {formatCurrency(dueAmount)}
                      </td>

                      {/* Credit (Paid ₹) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-emerald-700">
                        {formatCurrency(paidAmount)}
                      </td>

                      {/* Status Badge */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {isPaid ? (
                          <div>
                            <span className="inline-flex items-center gap-1 bg-emerald-600 text-white font-bold text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider shadow-2xs">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>PAID</span>
                            </span>
                            <div className="text-[9px] text-slate-500 mt-0.5">
                              {monthPayment.staff.split(' ')[0]} • #{monthPayment.receiptSheet}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 font-bold text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider border border-rose-200">
                            <Clock className="w-3 h-3" />
                            <span>DUE</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedResidentId(resident.id);
                              window.scrollTo({ top: 120, behavior: 'smooth' });
                            }}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold px-2 py-1 rounded text-[11px] border border-slate-300 transition cursor-pointer"
                            title="Load in Collection Desk"
                          >
                            Open Desk
                          </button>

                          {!isPaid && (
                            <button
                              type="button"
                              onClick={() => onQuickPay(resident)}
                              className="bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold px-2.5 py-1 rounded text-[11px] transition cursor-pointer shadow-sm"
                            >
                              Pay Now
                            </button>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => onEditResident(resident.id)}
                              className="p-1 text-slate-400 hover:text-slate-700 transition cursor-pointer"
                              title="Edit Member"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No records match the filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* 12-MONTH MATRIX INTERACTIVE GRID VIEW */
        <div className="relative">
          {/* Quick Checkoff Informative Header Banner */}
          <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800">
            <div className="flex items-center gap-2 text-xs flex-wrap">
              <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 text-white font-black text-[10px] tracking-wide flex items-center gap-1 shadow-sm">
                <Zap className="w-3 h-3 fill-current hidden sm:inline" />
                <span className="sm:hidden">12-MO MATRIX</span>
                <span className="hidden sm:inline">1-CLICK FAST REGISTER CHECK-OFF</span>
              </span>

              {/* Mobile Half-Year Filter Selector */}
              <div className="inline-flex bg-slate-800 p-0.5 rounded-lg text-[10px] font-bold border border-slate-700">
                <button
                  type="button"
                  onClick={() => setMatrixMobileHalf('all')}
                  className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                    matrixMobileHalf === 'all'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Show all 12 months"
                >
                  All 12
                </button>
                <button
                  type="button"
                  onClick={() => setMatrixMobileHalf('h1')}
                  className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                    matrixMobileHalf === 'h1'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Show Jan to Jun (H1)"
                >
                  Jan–Jun
                </button>
                <button
                  type="button"
                  onClick={() => setMatrixMobileHalf('h2')}
                  className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                    matrixMobileHalf === 'h2'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title="Show Jul to Dec (H2)"
                >
                  Jul–Dec
                </button>
              </div>

              {/* Mobile Tap-To-Mark Protection Toggle */}
              <button
                type="button"
                onClick={() => setMobileMarkEnabled(!mobileMarkEnabled)}
                className={`md:hidden px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer border ${
                  mobileMarkEnabled
                    ? 'bg-emerald-700 text-emerald-100 border-emerald-500 shadow-2xs'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
                title="Toggle tap-to-mark on mobile"
              >
                {mobileMarkEnabled ? (
                  <>
                    <Unlock className="w-3 h-3 text-emerald-300" />
                    <span>Tap to Mark: ON</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3 text-slate-400" />
                    <span>Safe Scroll</span>
                  </>
                )}
              </button>

              <span className="text-slate-300 hidden lg:inline text-[11px]">
                Click any cell to toggle <strong className="text-emerald-300">Paid (✓)</strong> or <strong className="text-rose-300">Unpaid (-)</strong>. Type in <strong className="text-sky-300">Std</strong> to update count.
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleStandardizeAllStudentsFor2026}
                className="px-2 py-1 rounded-lg bg-blue-900/80 hover:bg-blue-800 text-blue-200 border border-blue-700/60 text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                title="Format all students to A, B, C... and assign random classes for 2026 report"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                <span className="hidden sm:inline">⚡ Standardize 2026 Students (A, B, C...)</span>
                <span className="sm:hidden">⚡ Std A, B, C</span>
              </button>
              <span className="text-[11px] text-slate-300">
                Register Year: <strong className="text-emerald-400 font-bold text-xs">{selectedYear}</strong>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-950 text-slate-200 uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="py-2.5 px-1.5 sticky left-0 bg-slate-950 text-emerald-400 z-20 w-16 text-center text-[10px] border-r border-slate-800">
                    Sl / ID
                  </th>
                  <th className="py-2.5 px-2.5 sticky left-16 bg-slate-950 text-slate-200 z-20 w-36 sm:w-44 text-left border-r border-slate-800">
                    Name
                  </th>
                  <th className="py-2.5 px-1 bg-slate-900 text-sky-300 z-10 w-14 text-center border-r border-slate-800" title="Type number to update student count">
                    Std
                  </th>
                  {displayMonths.map(({ mShort }) => (
                    <th key={mShort} className="py-2.5 px-1 text-center w-14">
                      {mShort}
                    </th>
                  ))}
                  <th className="py-2.5 px-2.5 text-right bg-slate-900 text-emerald-300 w-24">Total Paid</th>
                  <th className="py-2.5 px-2.5 text-right bg-slate-900 text-rose-400 w-24">Annual Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredData.map((resident) => {
                  const yearSummary = calculateYearlySummary(resident, selectedYear, feeRules);
                  const slNumber = getMemberSerialForYear(resident, selectedYear);
                  const activeStudentsCount = (resident.students || []).filter(
                    (s) => s.stoppedYear === null
                  ).length;

                  return (
                    <tr key={resident.id} className="hover:bg-slate-50 transition group">
                      {/* Sl # on Top, ID Number Stacked Under */}
                      <td className="py-1.5 px-1.5 font-mono sticky left-0 bg-white group-hover:bg-slate-50 shadow-sm whitespace-nowrap z-10 w-16 text-center border-r border-slate-100">
                        <div className="font-extrabold text-slate-900 text-xs leading-tight">
                          #{slNumber}
                        </div>
                        <div className="text-[10px] text-slate-500 font-medium leading-none mt-0.5">
                          {resident.permanentId}
                        </div>
                      </td>

                      {/* Member Name */}
                      <td className="py-2 px-2.5 font-bold text-slate-800 font-malayalam sticky left-16 bg-white group-hover:bg-slate-50 shadow-sm whitespace-nowrap truncate max-w-[130px] sm:max-w-[170px] z-10 border-r border-slate-200">
                        {resident.name}
                      </td>

                      {/* Type-a-Number Students Column (No + button, no student details clutter) */}
                      <td className="py-1.5 px-1 text-center whitespace-nowrap bg-white group-hover:bg-slate-50 border-r border-slate-200 w-14">
                        <input
                          type="number"
                          min={0}
                          max={15}
                          value={activeStudentsCount}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            handleUpdateStudentCount(resident, isNaN(val) ? 0 : Math.max(0, val));
                          }}
                          className="w-10 py-1 text-center font-bold text-xs bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 focus:border-emerald-600 rounded focus:ring-1 focus:ring-emerald-500 focus:outline-none transition shadow-2xs"
                          title="Type student count (0 for Mahallu ₹100, 1+ for Madrasa ₹150/std)"
                        />
                      </td>

                      {/* Display Months (All 12 or Filtered Half for Mobile) */}
                      {yearSummary.months
                        .filter((m) => {
                          if (matrixMobileHalf === 'h1') return m.monthIdx < 6;
                          if (matrixMobileHalf === 'h2') return m.monthIdx >= 6;
                          return true;
                        })
                        .map((m) => {
                          const isPaid = m.paid;

                          return (
                            <td
                              key={m.monthKey}
                              className="py-1 px-0.5 text-center whitespace-nowrap"
                            >
                              {isPaid ? (
                                <div className="relative group/cell flex items-center justify-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.innerWidth < 768 && !mobileMarkEnabled) return;
                                      toggleMonthPaymentDirect({
                                        residentId: resident.id,
                                        year: selectedYear,
                                        monthIdx: m.monthIdx,
                                      });
                                    }}
                                    className={`w-full py-1.5 px-0.5 rounded bg-emerald-700 hover:bg-rose-600 text-white font-bold text-[10px] transition shadow-2xs flex items-center justify-center group/btn ${
                                      !mobileMarkEnabled
                                        ? 'pointer-events-none md:pointer-events-auto cursor-default md:cursor-pointer'
                                        : 'cursor-pointer active:scale-95'
                                    }`}
                                    title={`Paid ₹${m.paidAmount} (${m.paymentDetails?.staff || 'Checked'}). Click to uncheck / mark unpaid`}
                                  >
                                    <span className="md:group-hover/btn:hidden">₹{m.paidAmount}</span>
                                    <span className="hidden md:group-hover/btn:inline text-[9px]">✕ Uncheck</span>
                                  </button>

                                  {m.paymentDetails && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onOpenReceipt(m.paymentDetails, resident, m.monthName);
                                      }}
                                      className="opacity-0 group-hover/cell:opacity-100 absolute -top-1 -right-1 bg-slate-950 hover:bg-slate-800 text-emerald-400 rounded-full p-0.5 transition shadow z-20 cursor-pointer"
                                      title="View Full Receipt"
                                    >
                                      <Receipt className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.innerWidth < 768 && !mobileMarkEnabled) return;
                                    toggleMonthPaymentDirect({
                                      residentId: resident.id,
                                      year: selectedYear,
                                      monthIdx: m.monthIdx,
                                    });
                                  }}
                                  className={`w-full py-1.5 px-0.5 rounded bg-slate-100 hover:bg-emerald-600 text-slate-400 hover:text-white font-semibold text-[11px] border border-dashed border-slate-300 hover:border-emerald-600 transition shadow-2xs group flex items-center justify-center ${
                                    !mobileMarkEnabled
                                      ? 'pointer-events-none md:pointer-events-auto cursor-default md:cursor-pointer'
                                      : 'cursor-pointer active:scale-95'
                                  }`}
                                  title={`Due ₹${m.expectedFee}. 1-Click to check off as PAID`}
                                >
                                  <span className="md:group-hover:hidden">-</span>
                                  <span className="hidden md:group-hover:inline font-bold text-[9px]">
                                    ✓ ₹{m.expectedFee}
                                  </span>
                                </button>
                              )}
                            </td>
                          );
                        })}

                      <td className="py-2.5 px-3 text-right font-extrabold text-emerald-800 whitespace-nowrap bg-emerald-50/50">
                        {formatCurrency(yearSummary.totalPaid)}
                      </td>

                      <td className="py-2.5 px-3 text-right font-extrabold text-rose-700 whitespace-nowrap bg-rose-50/50">
                        {formatCurrency(yearSummary.totalDue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
