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
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        {/* 1. Collector's Yearly Collection */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs hover:shadow-sm transition-shadow">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>My {selectedYear} Collection</span>
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(collectorSummary.yearTotal)}
            </span>
            <span className="text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full font-semibold">
              {selectedYear} Total
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 font-medium tabular-nums">
            <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
              <Receipt className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              {collectorSummary.yearReceipts} receipts
            </span>
            <span>{collectorSummary.yearFamilies} families covered</span>
          </div>
        </div>

        {/* 2. Collector's Monthly Collection */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs hover:shadow-sm transition-shadow">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>My {activeMonthName} Collection</span>
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(collectorSummary.monthTotal)}
            </span>
            <span className="text-[11px] bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded-full font-semibold">
              {activeMonthName} Fee
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 font-medium tabular-nums gap-2">
            <span className="font-semibold text-slate-800">
              {collectorSummary.monthReceipts} receipts · {collectorSummary.monthFamilies} families
            </span>
            <span>Cash: {formatCurrency(collectorSummary.cashMonthTotal)}</span>
          </div>
        </div>

        {/* 3. Date Collection & Receipt Book */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs hover:shadow-sm transition-shadow sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
              <span>
                {collectorSelectedDate === todayStr
                  ? 'Today Collection'
                  : formatShortDateLabel(collectorSelectedDate)}
              </span>
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(collectorSummary.todayTotal)}
            </span>
            <span className="text-xs text-slate-600 font-medium tabular-nums">
              {collectorSummary.todayReceipts} receipts · {collectorSummary.bookNo}
              {collectorSummary.nextSheetNo !== undefined ? ` #${collectorSummary.nextSheetNo}` : ''}
            </span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <input
                type="date"
                aria-label="Select date to view collector collection"
                value={collectorSelectedDate}
                onChange={(e) => setCollectorSelectedDate(e.target.value || todayStr)}
                className="text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-600 cursor-pointer"
              />
              {collectorSelectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => setCollectorSelectedDate(todayStr)}
                  className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-1 rounded-lg cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsDateModalOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg cursor-pointer transition shrink-0"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>View ({collectorSummary.todayReceipts})</span>
            </button>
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
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Year {selectedYear} Income
          </span>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2 flex-wrap">
          <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(totalYearIncome)}
          </span>
          <span className="text-xs text-slate-600 font-medium tabular-nums">
            / {formatCurrency(totalYearExpected)}
          </span>
        </div>
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] mb-1.5 font-medium">
            <span className="text-emerald-700 font-bold tabular-nums">{yearPercentage}% Target</span>
            <span className="text-slate-600 tabular-nums">
              Bal: {formatCurrency(Math.max(0, totalYearExpected - totalYearIncome))}
            </span>
          </div>
          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, yearPercentage)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 2. Active Month Collected */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            {activeMonthName} Collected
          </span>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <CheckCircle className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline gap-2 flex-wrap">
          <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(currentMonthObligationCollected)}
          </span>
          <span className="text-xs text-slate-600 font-medium tabular-nums">
            / {formatCurrency(currentMonthExpected)}
          </span>
        </div>
        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] mb-1.5 font-medium">
            <span className="text-emerald-700 font-bold tabular-nums">
              {monthObligationPercentage}% Collected
            </span>
            <span className="text-slate-600 tabular-nums">
              Due: {formatCurrency(Math.max(0, currentMonthExpected - currentMonthObligationCollected))}
            </span>
          </div>
          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
            <div
              className="bg-emerald-600 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, monthObligationPercentage)}%` }}
            />
          </div>
        </div>
      </div>

      {/* 3. Cash Inflow & Compact By Date Filter */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600 truncate">
            {adminSelectedDate
              ? adminSelectedDate === todayStr
                ? 'Today Collection'
                : formatShortDateLabel(adminSelectedDate)
              : `Total in ${activeMonthName}`}
          </span>
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
            <Coins className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-2 flex-wrap">
          <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(
              adminDateSummary ? adminDateSummary.totalAmount : totalCashCollectedInMonth
            )}
          </span>
          <span className="text-[11px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            {adminSelectedDate
              ? `${adminDateSummary?.receiptCount || 0} receipts`
              : `${receiptsCountInMonth} entries`}
          </span>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 min-w-0">
            <input
              type="date"
              aria-label="Select date to view payments"
              value={adminSelectedDate}
              onChange={(e) => setAdminSelectedDate(e.target.value)}
              title="Filter inflow by specific date"
              className="text-[11px] font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-600 cursor-pointer max-w-[116px]"
            />
            {adminSelectedDate && (
              <button
                type="button"
                onClick={() => setAdminSelectedDate('')}
                className="text-[10px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-1.5 py-1 rounded-lg cursor-pointer"
              >
                All
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (!adminSelectedDate) setAdminSelectedDate(todayStr);
              setIsDateModalOpen(true);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-lg cursor-pointer transition shrink-0"
          >
            <Eye className="w-3 h-3" aria-hidden="true" />
            <span>{adminDateSummary ? `View (${adminDateSummary.receiptCount})` : 'By Date'}</span>
          </button>
        </div>
      </div>

      {/* 4. Registered Categories */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
            Registered Categories
          </span>
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center shrink-0">
            <GraduationCap className="w-4 h-4" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3 flex items-baseline justify-between gap-2">
          <div>
            <div className="text-lg font-extrabold text-slate-900 flex items-center gap-1.5 tabular-nums">
              <span>{studentFamiliesCount}</span>
              <span className="text-xs font-medium text-slate-600">Students</span>
            </div>
            <div className="text-[11px] text-slate-600 font-medium tabular-nums">
              ₹{feeRules.find((r) => r.year === selectedYear)?.studentFee || 150}/student
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-extrabold text-slate-900 flex items-center justify-end gap-1.5 tabular-nums">
              <span>{mahalluFamiliesCount}</span>
              <span className="text-xs font-medium text-slate-600">Mahallu</span>
            </div>
            <div className="text-[11px] text-slate-600 font-medium tabular-nums">
              ₹{feeRules.find((r) => r.year === selectedYear)?.mahalluFee || 100}/mo
            </div>
          </div>
        </div>
        <div className="mt-3 flex h-2 rounded-full overflow-hidden bg-slate-100">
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
