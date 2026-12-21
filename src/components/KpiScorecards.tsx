import React, { useMemo, useState } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES } from '../types';
import {
  calculateMonthlyFee,
  calculateYearlySummary,
  formatCurrency,
  getLocalDateString,
  getPaymentsForDate,
  isEntryForCollector,
} from '../utils/feeCalculator';
import { DatePaymentsModal } from './modals/DatePaymentsModal';
import {
  IndianRupee,
  CheckCircle,
  Coins,
  GraduationCap,
  TrendingUp,
  Wallet,
  Receipt,
  UserCheck,
  FileSpreadsheet,
  Eye,
} from 'lucide-react';

function formatShortDateLabel(dateStr: string): string {
  const [y, m, d] = (dateStr || '').split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

interface KpiScorecardsProps {
  onOpenProfile?: () => void;
  onOpenUsthadReport?: () => void;
}

export const KpiScorecards: React.FC<KpiScorecardsProps> = ({
  onOpenProfile,
  onOpenUsthadReport,
}) => {
  const {
    residents,
    collectors,
    ledgerEntries,
    selectedYear,
    selectedMonthIdx,
    feeRules,
    currentUser,
    getMemberSerialForYear,
  } = useMadrasa();

  const isCollectorDesk = currentUser.role !== 'admin';
  const activeMonthName = MONTH_NAMES[selectedMonthIdx];
  const activeMonthKey = `${activeMonthName} ${selectedYear}`;
  const todayStr = useMemo(() => getLocalDateString(), []);

  const [collectorSelectedDate, setCollectorSelectedDate] = useState<string>(todayStr);
  const [adminSelectedDate, setAdminSelectedDate] = useState<string>('');
  const [isDateModalOpen, setIsDateModalOpen] = useState<boolean>(false);

  const collectorDateSummary = useMemo(() => {
    if (!isCollectorDesk) return null;
    return getPaymentsForDate({
      ledgerEntries,
      residents,
      dateStr: collectorSelectedDate || todayStr,
      collectorUser: currentUser,
      getMemberSerialForYear,
    });
  }, [
    isCollectorDesk,
    ledgerEntries,
    residents,
    collectorSelectedDate,
    todayStr,
    currentUser,
    getMemberSerialForYear,
  ]);

  const adminDateSummary = useMemo(() => {
    if (isCollectorDesk || !adminSelectedDate) return null;
    return getPaymentsForDate({
      ledgerEntries,
      residents,
      dateStr: adminSelectedDate,
      collectorUser: null,
      getMemberSerialForYear,
    });
  }, [
    isCollectorDesk,
    adminSelectedDate,
    ledgerEntries,
    residents,
    getMemberSerialForYear,
  ]);

  const collectorSummary = useMemo(() => {
    if (!isCollectorDesk) return null;
    const myEntries = ledgerEntries.filter((entry) => isEntryForCollector(entry, currentUser));
    const yearEntries = myEntries.filter((entry) => entry.year === selectedYear);
    const monthEntries = yearEntries.filter((entry) =>
      entry.collectionMonth.startsWith(activeMonthName)
    );
    const cashMonthEntries = myEntries.filter((entry) => {
      if (!entry.date) return false;
      const d = new Date(entry.date);
      return (
        !isNaN(d.getTime()) &&
        d.getFullYear() === selectedYear &&
        d.getMonth() === selectedMonthIdx
      );
    });

    const matchedCollector = collectors.find(
      (c) =>
        (currentUser.collectorId && c.id === currentUser.collectorId) ||
        (currentUser.assignedBook && c.receiptBook === currentUser.assignedBook) ||
        c.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase()
    );

    const yearTotal = yearEntries.reduce((s, e) => s + e.amount, 0);
    const monthTotal = monthEntries.reduce((s, e) => s + e.amount, 0);
    const cashMonthTotal = cashMonthEntries.reduce((s, e) => s + e.amount, 0);

    return {
      yearTotal,
      yearReceipts: yearEntries.length,
      yearFamilies: new Set(yearEntries.map((e) => e.residentId)).size,
      monthTotal,
      monthReceipts: monthEntries.length,
      monthFamilies: new Set(monthEntries.map((e) => e.residentId)).size,
      cashMonthTotal,
      cashMonthReceipts: cashMonthEntries.length,
      todayTotal: collectorDateSummary?.totalAmount || 0,
      todayReceipts: collectorDateSummary?.receiptCount || 0,
      bookNo: matchedCollector?.receiptBook || currentUser.assignedBook || 'Book #',
      nextSheetNo: matchedCollector?.currentReceiptNo,
      photoUrl: matchedCollector?.photoUrl ?? currentUser.photoUrl ?? null,
      phone: matchedCollector?.phone || currentUser.phone || '',
    };
  }, [
    isCollectorDesk,
    ledgerEntries,
    collectors,
    currentUser,
    selectedYear,
    activeMonthName,
    selectedMonthIdx,
    collectorDateSummary,
  ]);

  if (isCollectorDesk && collectorSummary) {
    const initials = (currentUser.name || 'US')
      .trim()
      .split(/\s+/)
      .map((p) => p[0] || '')
      .join('')
      .slice(0, 2)
      .toUpperCase();

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* 1. Collector's Yearly Collection */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md hover:border-slate-300 transition-all relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-emerald-600" />
              <span>My {selectedYear} Collection</span>
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">
              {formatCurrency(collectorSummary.yearTotal)}
            </span>
            <span className="text-[11px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded font-semibold">
              {selectedYear} Total
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600 font-medium">
            <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
              <Receipt className="w-3 h-3 text-emerald-600" />
              {collectorSummary.yearReceipts} receipts
            </span>
            <span>{collectorSummary.yearFamilies} families covered</span>
          </div>
        </div>

        {/* 2. Collector's Monthly Collection */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md hover:border-slate-300 transition-all relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 to-indigo-600" />
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <CheckCircle className="w-3.5 h-3.5 text-blue-600" />
              <span>My {activeMonthName} Collection</span>
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900">
              {formatCurrency(collectorSummary.monthTotal)}
            </span>
            <span className="text-[11px] bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded font-semibold">
              {activeMonthName} Fee
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600 font-medium">
            <span className="text-blue-800 font-semibold">
              {collectorSummary.monthReceipts} receipts • {collectorSummary.monthFamilies} families
            </span>
            <span>
              Cash in month: {formatCurrency(collectorSummary.cashMonthTotal)}
            </span>
          </div>
        </div>

        {/* 3. Date Collection & Receipt Book */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md hover:border-slate-300 transition-all relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-600" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {collectorSelectedDate === todayStr
                  ? 'Today Collection'
                  : 'Date Collection'}
              </span>
            </span>
            <div className="flex items-center gap-1">
              <input
                type="date"
                value={collectorSelectedDate}
                onChange={(e) =>
                  setCollectorSelectedDate(e.target.value || todayStr)
                }
                title="Select date to view collection"
                className="text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-300 rounded-md px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
              />
              {collectorSelectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => setCollectorSelectedDate(todayStr)}
                  className="text-[10px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-black text-slate-900">
              {formatCurrency(collectorSummary.todayTotal)}
            </span>
            <span className="text-[11px] text-slate-500 font-medium">
              {collectorSelectedDate === todayStr
                ? `Today (${collectorSummary.todayReceipts} receipts)`
                : `${formatShortDateLabel(collectorSelectedDate)} (${collectorSummary.todayReceipts} receipts)`}
            </span>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded font-mono truncate">
                {collectorSummary.bookNo}
              </span>
              {collectorSummary.nextSheetNo !== undefined && (
                <span className="text-emerald-800 font-mono truncate">
                  #{collectorSummary.nextSheetNo}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsDateModalOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-md cursor-pointer transition shrink-0"
            >
              <Eye className="w-3 h-3" />
              <span>View ({collectorSummary.todayReceipts})</span>
            </button>
          </div>
        </div>

        {/* 4. Collector Profile Card & Actions */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md hover:border-slate-300 transition-all relative overflow-hidden flex flex-col justify-between">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-slate-800 via-blue-900 to-emerald-700" />
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-600 to-teal-700 text-white font-black text-xs flex items-center justify-center overflow-hidden border border-emerald-300 flex-shrink-0">
              {collectorSummary.photoUrl ? (
                <img
                  src={collectorSummary.photoUrl}
                  alt={currentUser.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-slate-900 text-xs truncate">{currentUser.name}</div>
              <div className="text-[10px] text-slate-500 truncate">
                {collectorSummary.phone || currentUser.email || 'Authorized Collector'}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            {onOpenProfile && (
              <button
                type="button"
                onClick={onOpenProfile}
                className="flex-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer transition"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>My Profile</span>
              </button>
            )}
            {onOpenUsthadReport && (
              <button
                type="button"
                onClick={onOpenUsthadReport}
                className="flex-1 px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer transition"
                title="View details and Share as PDF or Text"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Report &amp; Share</span>
              </button>
            )}
          </div>
        </div>

        <DatePaymentsModal
          isOpen={isDateModalOpen}
          onClose={() => setIsDateModalOpen(false)}
          selectedDate={collectorSelectedDate}
          onDateChange={(nextDate) => setCollectorSelectedDate(nextDate || todayStr)}
        />
      </div>
    );
  }

  let totalYearIncome = 0;
  let totalYearExpected = 0;

  let currentMonthObligationCollected = 0;
  let currentMonthExpected = 0;
  let enteredPayersCount = 0;
  let studentFamiliesCount = 0;
  let mahalluFamiliesCount = 0;

  // Real-world total cash collected during this calendar month (by payment date)
  // E.g. When December or multi-month fee is paid on November, it is counted here in November Total Get Amount!
  let totalCashCollectedInMonth = 0;
  let receiptsCountInMonth = 0;

  residents.forEach((resident) => {
    // 1. Year Summary calculations
    const summary = calculateYearlySummary(resident, selectedYear, feeRules);
    totalYearIncome += summary.totalPaid;
    totalYearExpected += summary.totalExpected;

    // 2. Active Month obligation calculations
    const { fee, activeCount } = calculateMonthlyFee(
      resident,
      selectedYear,
      selectedMonthIdx,
      feeRules
    );
    currentMonthExpected += fee;

    if (activeCount > 0) {
      studentFamiliesCount++;
    } else {
      mahalluFamiliesCount++;
    }

    const payment = resident.months[activeMonthKey];
    if (payment?.paid) {
      enteredPayersCount++;
      currentMonthObligationCollected += payment.amount;
    }

    // 3. Real-world payments received during this calendar month (by payment date)
    Object.entries(resident.months).forEach(([_, p]) => {
      if (p?.paid && p.date) {
        const d = new Date(p.date);
        if (
          !isNaN(d.getTime()) &&
          d.getFullYear() === selectedYear &&
          d.getMonth() === selectedMonthIdx
        ) {
          totalCashCollectedInMonth += p.amount;
          receiptsCountInMonth++;
        }
      }
    });
  });

  const totalFolios = residents.length;

  const yearPercentage =
    totalYearExpected > 0
      ? Math.round((totalYearIncome / totalYearExpected) * 100)
      : 0;

  const monthObligationPercentage =
    currentMonthExpected > 0
      ? Math.round((currentMonthObligationCollected / currentMonthExpected) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {/* 1. Year Income */}
      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md hover:border-slate-300 transition-all relative overflow-hidden group">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700" />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Year {selectedYear} Income</span>
          </span>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
            <IndianRupee className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-black text-slate-900">
            {formatCurrency(totalYearIncome)}
          </span>
          <span className="text-xs text-slate-500 font-medium">
            / {formatCurrency(totalYearExpected)}
          </span>
        </div>
        <div className="mt-2.5">
          <div className="flex items-center justify-between text-[11px] mb-1 font-medium">
            <span className="text-emerald-700 font-semibold">{yearPercentage}% Year Target</span>
            <span className="text-slate-500">
              Bal: {formatCurrency(Math.max(0, totalYearExpected - totalYearIncome))}
            </span>
          </div>
          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-emerald-600 to-teal-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, yearPercentage)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. Active Month Fee Collected (e.g. November Collected) */}
      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md hover:border-slate-300 transition-all relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 to-indigo-600" />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <IndianRupee className="w-3.5 h-3.5 text-blue-600" />
            <span>{activeMonthName} Collected</span>
          </span>
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center">
            <CheckCircle className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-black text-slate-900">
            {formatCurrency(currentMonthObligationCollected)}
          </span>
          <span className="text-xs text-slate-500 font-medium">
            / {formatCurrency(currentMonthExpected)}
          </span>
        </div>
        <div className="mt-2.5">
          <div className="flex items-center justify-between text-[11px] mb-1 font-medium">
            <span className="text-blue-700 font-semibold">{monthObligationPercentage}% Month Target</span>
            <span className="text-slate-500">
              Bal: {formatCurrency(Math.max(0, currentMonthExpected - currentMonthObligationCollected))}
            </span>
          </div>
          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-blue-600 to-indigo-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, monthObligationPercentage)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3. Card 3: Total Collected in Month OR Specific Selected Date */}
      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md hover:border-slate-300 transition-all relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-600" />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 min-w-0">
            <Coins className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
            <span className="truncate">
              {adminSelectedDate
                ? adminSelectedDate === todayStr
                  ? 'Today Collection'
                  : formatShortDateLabel(adminSelectedDate)
                : `Total in ${activeMonthName}`}
            </span>
          </span>
          <div className="flex items-center gap-1 flex-shrink-0">
            <input
              type="date"
              value={adminSelectedDate}
              onChange={(e) => setAdminSelectedDate(e.target.value)}
              title="Select a date to view payments (or clear for full month)"
              className="text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-300 rounded-md px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer max-w-[122px]"
            />
            {adminSelectedDate ? (
              <button
                type="button"
                onClick={() => setAdminSelectedDate('')}
                className="text-[10px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 px-1.5 py-0.5 rounded cursor-pointer"
                title="Back to monthly total"
              >
                Month
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAdminSelectedDate(todayStr)}
                className="text-[10px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded cursor-pointer"
                title="Show Today's Collection"
              >
                Today
              </button>
            )}
          </div>
        </div>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-black text-slate-900">
            {formatCurrency(
              adminDateSummary ? adminDateSummary.totalAmount : totalCashCollectedInMonth
            )}
          </span>
          <span className="text-[11px] text-emerald-800 font-semibold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            {adminSelectedDate ? 'Date Total' : 'Cash Inflow'}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600 gap-2">
          <span className="inline-flex items-center text-emerald-800 font-medium text-[11px]">
            <Receipt className="w-3 h-3 mr-1 text-emerald-600 flex-shrink-0" />
            {adminDateSummary
              ? `${adminDateSummary.receiptCount} receipts (${adminDateSummary.familyCount} families)`
              : `${receiptsCountInMonth} entries in ${activeMonthName}`}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!adminSelectedDate) setAdminSelectedDate(todayStr);
              setIsDateModalOpen(true);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2 py-0.5 rounded-md cursor-pointer transition shrink-0"
          >
            <Eye className="w-3 h-3" />
            <span>{adminDateSummary ? `View (${adminDateSummary.receiptCount})` : 'By Date'}</span>
          </button>
        </div>
      </div>

      {/* 4. Registered Tiers (Madrasa vs Mahallu) */}
      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md hover:border-slate-300 transition-all relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-slate-800 via-blue-900 to-emerald-700" />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            Registered Categories
          </span>
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center">
            <GraduationCap className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between">
          <div>
            <div className="text-lg font-bold text-slate-900 flex items-center gap-1">
              <span>{studentFamiliesCount}</span>
              <span className="text-[11px] font-normal text-slate-500">Student Families</span>
            </div>
            <div className="text-xs text-slate-500 font-medium">
              Rate: ₹{feeRules.find((r) => r.year === selectedYear)?.studentFee || 150}/student
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold text-slate-900 flex items-center justify-end gap-1">
              <span>{mahalluFamiliesCount}</span>
              <span className="text-[11px] font-normal text-slate-500">Mahallu</span>
            </div>
            <div className="text-xs text-slate-500 font-medium">
              Rate: ₹{feeRules.find((r) => r.year === selectedYear)?.mahalluFee || 100}/mo
            </div>
          </div>
        </div>
        <div className="mt-2.5 flex h-2 rounded-full overflow-hidden bg-slate-100">
          <div
            className="bg-blue-600 h-full"
            style={{
              width: `${totalFolios > 0 ? (studentFamiliesCount / totalFolios) * 100 : 50}%`,
            }}
            title="Madrasa Student Families"
          />
          <div
            className="bg-emerald-600 h-full"
            style={{
              width: `${totalFolios > 0 ? (mahalluFamiliesCount / totalFolios) * 100 : 50}%`,
            }}
            title="Standard Mahallu Families"
          />
        </div>
      </div>

      <DatePaymentsModal
        isOpen={isDateModalOpen}
        onClose={() => setIsDateModalOpen(false)}
        selectedDate={adminSelectedDate || todayStr}
        onDateChange={(nextDate) => setAdminSelectedDate(nextDate || todayStr)}
      />
    </div>
  );
};
