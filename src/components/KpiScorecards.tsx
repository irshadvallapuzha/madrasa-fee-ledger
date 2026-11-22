import React from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES } from '../types';
import {
  calculateMonthlyFee,
  calculateYearlySummary,
  formatCurrency,
} from '../utils/feeCalculator';
import {
  IndianRupee,
  CheckCircle,
  Coins,
  GraduationCap,
  TrendingUp,
  Wallet,
  Receipt,
} from 'lucide-react';

export const KpiScorecards: React.FC = () => {
  const { residents, selectedYear, selectedMonthIdx, feeRules } = useMadrasa();

  const activeMonthName = MONTH_NAMES[selectedMonthIdx];
  const activeMonthKey = `${activeMonthName} ${selectedYear}`;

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

      {/* 3. Card 3: Total Collected Amount in that Month (Real-World Cash Inflow) */}
      <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200/90 hover:shadow-md hover:border-slate-300 transition-all relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-600" />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5 text-emerald-600" />
            <span>Total Collected in {activeMonthName}</span>
          </span>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
            <TrendingUp className="w-4 h-4" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-black text-slate-900">
            {formatCurrency(totalCashCollectedInMonth)}
          </span>
          <span className="text-[11px] text-emerald-800 font-semibold bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
            Cash Inflow
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
          <span className="inline-flex items-center text-emerald-800 font-medium text-[11px]">
            <Receipt className="w-3 h-3 mr-1 text-emerald-600" />
            {receiptsCountInMonth} fee entries collected in {activeMonthName}
          </span>
          <span className="text-[10px] text-slate-500 font-medium">
            (Includes advance/arrears)
          </span>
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
    </div>
  );
};
