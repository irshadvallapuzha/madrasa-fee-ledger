import React, { useMemo, useState } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES, MONTH_SHORT_NAMES } from '../types';
import {
  calculateMonthlyFee,
  calculateYearlySummary,
  formatCurrency,
  getLocalDateString,
  getPaymentsForDate,
  getReconciledLedgerEntries,
  isEntryForCollector,
  parseDateParts,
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
  Calendar,
  Eye,
  X,
} from 'lucide-react';

function formatShortDateLabel(dateStr: string): string {
  const [y, m, d] = (dateStr || '').split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

export const KpiScorecards: React.FC = () => {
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
  const activeMonthShort = MONTH_SHORT_NAMES[selectedMonthIdx];
  const activeMonthKey = `${activeMonthName} ${selectedYear}`;
  const todayStr = useMemo(() => getLocalDateString(), []);

  const [collectorSelectedDate, setCollectorSelectedDate] = useState<string>(todayStr);
  const [adminSelectedDate, setAdminSelectedDate] = useState<string>('');
  const [isDateModalOpen, setIsDateModalOpen] = useState<boolean>(false);
  const [isDatePopoverOpen, setIsDatePopoverOpen] = useState<boolean>(false);

  const reconciledEntries = useMemo(
    () => getReconciledLedgerEntries(ledgerEntries, residents, getMemberSerialForYear),
    [ledgerEntries, residents, getMemberSerialForYear]
  );

  const collectorDateSummary = useMemo(() => {
    if (!isCollectorDesk) return null;
    return getPaymentsForDate({
      ledgerEntries: reconciledEntries,
      residents,
      dateStr: collectorSelectedDate || todayStr,
      collectorUser: currentUser,
      getMemberSerialForYear,
    });
  }, [
    isCollectorDesk,
    reconciledEntries,
    residents,
    collectorSelectedDate,
    todayStr,
    currentUser,
    getMemberSerialForYear,
  ]);

  const adminDateSummary = useMemo(() => {
    if (isCollectorDesk || !adminSelectedDate) return null;
    return getPaymentsForDate({
      ledgerEntries: reconciledEntries,
      residents,
      dateStr: adminSelectedDate,
      collectorUser: null,
      getMemberSerialForYear,
    });
  }, [
    isCollectorDesk,
    adminSelectedDate,
    reconciledEntries,
    residents,
    getMemberSerialForYear,
  ]);

  const collectorSummary = useMemo(() => {
    if (!isCollectorDesk) return null;
    const myEntries = reconciledEntries.filter((entry) => isEntryForCollector(entry, currentUser));
    const yearEntries = myEntries.filter((entry) => entry.year === selectedYear);
    const monthEntries = yearEntries.filter((entry) =>
      entry.collectionMonth.startsWith(activeMonthName)
    );
    const cashMonthEntries = myEntries.filter((entry) => {
      const pDate = parseDateParts(entry.date);
      return (
        pDate !== null &&
        pDate.year === selectedYear &&
        pDate.monthIdx === selectedMonthIdx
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
    };
  }, [
    isCollectorDesk,
    reconciledEntries,
    collectors,
    currentUser,
    selectedYear,
    activeMonthName,
    selectedMonthIdx,
    collectorDateSummary,
  ]);

  if (isCollectorDesk && collectorSummary) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4 mb-5 sm:mb-6">
        {/* 1. Collector's Yearly Collection */}
        <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
              <span className="sm:hidden">My {selectedYear}</span>
              <span className="hidden sm:inline">My {selectedYear} Collection</span>
            </span>
            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <IndianRupee className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline gap-2 flex-wrap">
            <span className="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(collectorSummary.yearTotal)}
            </span>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] sm:text-xs text-slate-600 font-medium tabular-nums gap-1 flex-wrap">
            <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
              <Receipt className="w-3 h-3 text-emerald-700" aria-hidden="true" />
              {collectorSummary.yearReceipts} rcpts
            </span>
            <span className="hidden sm:inline">{collectorSummary.yearFamilies} families</span>
          </div>
        </div>

        {/* 2. Collector's Monthly Collection */}
        <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
              <span className="sm:hidden">{activeMonthShort} Fee</span>
              <span className="hidden sm:inline">My {activeMonthName} Collection</span>
            </span>
            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline gap-2 flex-wrap">
            <span className="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(collectorSummary.monthTotal)}
            </span>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] sm:text-xs text-slate-600 font-medium tabular-nums gap-1 flex-wrap">
            <span className="font-semibold text-slate-800">
              {collectorSummary.monthReceipts} rcpts
            </span>
            <span className="truncate">Cash {formatCurrency(collectorSummary.cashMonthTotal)}</span>
          </div>
        </div>

        {/* 3. Date Collection & Compact Popover */}
        <div className="relative col-span-2 lg:col-span-1 bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 truncate">
              <Coins className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                {collectorSelectedDate === todayStr
                  ? 'Today'
                  : formatShortDateLabel(collectorSelectedDate)}
              </span>
            </span>
            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
              <Receipt className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline gap-2 flex-wrap">
            <span className="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(collectorSummary.todayTotal)}
            </span>
            <span className="text-[11px] sm:text-xs text-slate-600 font-medium tabular-nums">
              {collectorSummary.todayReceipts} rcpts · {collectorSummary.bookNo}
              {collectorSummary.nextSheetNo !== undefined ? ` #${collectorSummary.nextSheetNo}` : ''}
            </span>
          </div>
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsDatePopoverOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2.5 py-1.5 rounded-lg cursor-pointer transition"
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Change Date</span>
            </button>
            <button
              type="button"
              onClick={() => setIsDateModalOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-lg cursor-pointer transition shrink-0"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>View ({collectorSummary.todayReceipts})</span>
            </button>
          </div>

          {isDatePopoverOpen && (
            <div className="absolute right-3 bottom-14 z-30 w-60 bg-white border border-slate-200 rounded-xl shadow-xl p-3 space-y-2 text-xs animate-fadeIn">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">Select Collection Date</span>
                <button
                  type="button"
                  aria-label="Close date selector"
                  onClick={() => setIsDatePopoverOpen(false)}
                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <input
                type="date"
                aria-label="Select date to view collector collection"
                value={collectorSelectedDate}
                onChange={(e) => {
                  setCollectorSelectedDate(e.target.value || todayStr);
                  setIsDatePopoverOpen(false);
                }}
                className="w-full min-h-[38px] text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
              />
              {collectorSelectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => {
                    setCollectorSelectedDate(todayStr);
                    setIsDatePopoverOpen(false);
                  }}
                  className="w-full py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                >
                  Reset to Today
                </button>
              )}
            </div>
          )}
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
  let studentFamiliesCount = 0;
  let mahalluFamiliesCount = 0;

  let totalCashCollectedInMonth = 0;
  let receiptsCountInMonth = 0;

  residents.forEach((resident) => {
    const summary = calculateYearlySummary(resident, selectedYear, feeRules);
    totalYearIncome += summary.totalPaid;
    totalYearExpected += summary.totalExpected;

    const { fee, activeCount, isExemptNoFee } = calculateMonthlyFee(
      resident,
      selectedYear,
      selectedMonthIdx,
      feeRules
    );
    currentMonthExpected += fee;

    if (activeCount > 0) {
      studentFamiliesCount++;
    } else if (!isExemptNoFee) {
      mahalluFamiliesCount++;
    }

    const payment = resident.months[activeMonthKey];
    if (payment?.paid) {
      currentMonthObligationCollected += payment.amount;
    }

    Object.entries(resident.months).forEach(([_, p]) => {
      if (p?.paid && p.date) {
        const pDate = parseDateParts(p.date);
        if (
          pDate !== null &&
          pDate.year === selectedYear &&
          pDate.monthIdx === selectedMonthIdx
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
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-5 sm:mb-6">
      {/* 1. ANNUAL YEAR INCOME */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200 shadow-sm hover:shadow transition-shadow flex flex-col justify-between">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
            <span className="sm:hidden">Annual {selectedYear}</span>
            <span className="hidden sm:inline">Year {selectedYear} Income</span>
          </span>
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-2 sm:mt-3 flex items-baseline gap-1.5 flex-wrap">
          <span className="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(totalYearIncome)}
          </span>
          <span className="hidden sm:inline text-xs text-slate-600 font-medium tabular-nums">
            / {formatCurrency(totalYearExpected)}
          </span>
        </div>
        <div className="mt-2.5 sm:mt-3">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-1 font-medium gap-1">
            <span className="text-emerald-700 font-bold tabular-nums">{yearPercentage}% Target</span>
            <span className="hidden sm:inline text-slate-600 tabular-nums">
              Bal: {formatCurrency(Math.max(0, totalYearExpected - totalYearIncome))}
            </span>
          </div>
          <div className="w-full bg-slate-100 h-1.5 sm:h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, yearPercentage)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. MONTH COLLECTION */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200 shadow-sm hover:shadow transition-shadow flex flex-col justify-between">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
            <span className="sm:hidden">{activeMonthShort} Fee</span>
            <span className="hidden sm:inline">{activeMonthName} Collected</span>
          </span>
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <CheckCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-2 sm:mt-3 flex items-baseline gap-1.5 flex-wrap">
          <span className="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(currentMonthObligationCollected)}
          </span>
          <span className="hidden sm:inline text-xs text-slate-600 font-medium tabular-nums">
            / {formatCurrency(currentMonthExpected)}
          </span>
        </div>
        <div className="mt-2.5 sm:mt-3">
          <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-1 font-medium gap-1">
            <span className="text-emerald-700 font-bold tabular-nums">
              {monthObligationPercentage}% Paid
            </span>
            <span className="hidden sm:inline text-slate-600 tabular-nums">
              Due: {formatCurrency(Math.max(0, currentMonthExpected - currentMonthObligationCollected))}
            </span>
          </div>
          <div className="w-full bg-slate-100 h-1.5 sm:h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, monthObligationPercentage)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3. TODAY / INFLOW WITH COMPACT BY DATE POPOVER */}
      <div className="relative bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200 shadow-sm hover:shadow transition-shadow flex flex-col justify-between">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
            {adminSelectedDate
              ? adminSelectedDate === todayStr
                ? 'Today'
                : formatShortDateLabel(adminSelectedDate)
              : `In ${activeMonthShort}`}
          </span>
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
            <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </div>
        </div>

        <div className="mt-2 sm:mt-3 flex items-baseline gap-1.5 flex-wrap">
          <span className="text-lg sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(
              adminDateSummary ? adminDateSummary.totalAmount : totalCashCollectedInMonth
            )}
          </span>
          <span className="text-[10px] sm:text-[11px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded-full border border-emerald-200 tabular-nums">
            {adminSelectedDate
              ? `${adminDateSummary?.receiptCount || 0} rcpts`
              : `${receiptsCountInMonth} ent.`}
          </span>
        </div>

        <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => setIsDatePopoverOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2 py-1 rounded-lg cursor-pointer transition"
          >
            <Calendar className="w-3 h-3 text-emerald-700" aria-hidden="true" />
            <span>{adminSelectedDate ? 'Date Set' : 'By Date'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!adminSelectedDate) setAdminSelectedDate(todayStr);
              setIsDateModalOpen(true);
            }}
            className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-lg cursor-pointer transition shrink-0"
          >
            <Eye className="w-3 h-3" aria-hidden="true" />
            <span>{adminDateSummary ? `(${adminDateSummary.receiptCount})` : 'List'}</span>
          </button>
        </div>

        {isDatePopoverOpen && (
          <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 z-30 w-56 bg-white border border-slate-200 rounded-xl shadow-xl p-3 space-y-2 text-xs animate-fadeIn">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">Filter by Date</span>
              <button
                type="button"
                aria-label="Close date filter"
                onClick={() => setIsDatePopoverOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <input
              type="date"
              aria-label="Select date to view payments"
              value={adminSelectedDate}
              onChange={(e) => {
                setAdminSelectedDate(e.target.value);
                setIsDatePopoverOpen(false);
              }}
              className="w-full min-h-[38px] text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAdminSelectedDate(todayStr);
                  setIsDatePopoverOpen(false);
                }}
                className="flex-1 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold border border-emerald-200 cursor-pointer"
              >
                Today
              </button>
              {adminSelectedDate && (
                <button
                  type="button"
                  onClick={() => {
                    setAdminSelectedDate('');
                    setIsDatePopoverOpen(false);
                  }}
                  className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold border border-slate-200 cursor-pointer"
                >
                  All
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 4. FAMILIES & CATEGORIES */}
      <div className="bg-white rounded-2xl p-3.5 sm:p-5 border border-slate-200 shadow-sm hover:shadow transition-shadow flex flex-col justify-between">
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
            <span className="sm:hidden">Families ({totalFolios})</span>
            <span className="hidden sm:inline">Registered Categories</span>
          </span>
          <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
            <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-2 sm:mt-3 flex items-baseline justify-between gap-1">
          <div>
            <div className="text-base sm:text-lg font-extrabold text-slate-900 flex items-baseline gap-1 tabular-nums">
              <span>{studentFamiliesCount}</span>
              <span className="text-[10px] sm:text-xs font-medium text-slate-600">Std</span>
            </div>
            <div className="hidden sm:block text-[11px] text-slate-600 font-medium tabular-nums">
              ₹{feeRules.find((r) => r.year === selectedYear)?.studentFee || 150}/std
            </div>
          </div>
          <div className="text-right">
            <div className="text-base sm:text-lg font-extrabold text-slate-900 flex items-baseline justify-end gap-1 tabular-nums">
              <span>{mahalluFamiliesCount}</span>
              <span className="text-[10px] sm:text-xs font-medium text-slate-600">Mah.</span>
            </div>
            <div className="hidden sm:block text-[11px] text-slate-600 font-medium tabular-nums">
              ₹{feeRules.find((r) => r.year === selectedYear)?.mahalluFee || 100}/mo
            </div>
          </div>
        </div>
        <div className="mt-2.5 sm:mt-3 flex h-1.5 sm:h-2 rounded-full overflow-hidden bg-slate-100">
          <div
            className="bg-emerald-600 h-full"
            style={{
              width: `${totalFolios > 0 ? (studentFamiliesCount / totalFolios) * 100 : 50}%`,
            }}
            title="Madrasa Student Families"
          />
          <div
            className="bg-slate-400 h-full"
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
