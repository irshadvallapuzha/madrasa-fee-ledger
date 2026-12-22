import React, { useState, useEffect, useMemo } from 'react';
import {
  Resident,
  FeeRuleYear,
  MONTH_NAMES,
  MONTH_SHORT_NAMES,
} from '../../types';
import {
  calculateYearlySummary,
  getActiveStudentsInMonth,
  getStudentsForYear,
  formatCurrency,
  formatMonthsSpan,
} from '../../utils/feeCalculator';
import { CalendarCheck, Check, Info, X } from 'lucide-react';

interface MatrixBatchConfirmModalProps {
  isOpen: boolean;
  resident: Resident | null;
  year: number;
  targetMonthIdx: number;
  serialNumber: number;
  feeRules: FeeRuleYear[];
  onConfirmSelected: (monthIndices: number[]) => void;
  onConfirmSingle: () => void;
  onClose: () => void;
}

/**
 * Confirmation modal shown in 12-Month Matrix when clicking an unpaid month
 * that has earlier unpaid months in the same year, asking permission to mark
 * prior months while automatically respecting student enrollment start months.
 */
export const MatrixBatchConfirmModal: React.FC<MatrixBatchConfirmModalProps> = ({
  isOpen,
  resident,
  year,
  targetMonthIdx,
  serialNumber,
  feeRules,
  onConfirmSelected,
  onConfirmSingle,
  onClose,
}) => {
  const yearSummary = useMemo(() => {
    if (!resident) return null;
    return calculateYearlySummary(resident, year, feeRules);
  }, [resident, year, feeRules]);

  // Detect earliest month in this year where at least one student is active
  const studentStartMonthInYear = useMemo(() => {
    if (!resident) return 0;
    const yearStudents = getStudentsForYear(resident, year);
    if (yearStudents.length === 0) return 0;
    for (let m = 0; m <= targetMonthIdx; m++) {
      if (getActiveStudentsInMonth(yearStudents, year, m).length > 0) {
        return m;
      }
    }
    return 0;
  }, [resident, year, targetMonthIdx]);

  // Build candidate months (0 through targetMonthIdx)
  const candidateMonths = useMemo(() => {
    if (!yearSummary) return [];
    return yearSummary.months.filter((m) => m.monthIdx <= targetMonthIdx);
  }, [yearSummary, targetMonthIdx]);

  const [selectedMonths, setSelectedMonths] = useState<number[]>([]);

  useEffect(() => {
    if (!isOpen || !resident || !yearSummary) return;

    // Auto-select unpaid chargeable months starting from student enrollment start month
    const defaults = yearSummary.months
      .filter(
        (m) =>
          m.monthIdx <= targetMonthIdx &&
          !m.paid &&
          (m.monthIdx === targetMonthIdx ||
            (m.monthIdx >= studentStartMonthInYear && m.expectedFee > 0))
      )
      .map((m) => m.monthIdx);

    setSelectedMonths(defaults);
  }, [isOpen, resident, yearSummary, targetMonthIdx, studentStartMonthInYear]);

  if (!isOpen || !resident || !yearSummary) return null;

  const targetMonthName = MONTH_NAMES[targetMonthIdx];
  const targetMonthShort = MONTH_SHORT_NAMES[targetMonthIdx];
  const targetMonthInfo = yearSummary.months[targetMonthIdx];
  const unpaidCandidates = candidateMonths.filter((m) => !m.paid);
  const unpaidPriorMonths = unpaidCandidates.filter((m) => m.monthIdx < targetMonthIdx);

  const toggleMonth = (mIdx: number) => {
    // Target clicked month stays checked for primary batch action; prior unpaid months toggle freely
    if (mIdx === targetMonthIdx) return;
    setSelectedMonths((prev) =>
      prev.includes(mIdx)
        ? prev.filter((id) => id !== mIdx)
        : [...prev, mIdx].sort((a, b) => a - b)
    );
  };

  const selectFromMonth = (startIdx: number) => {
    const next = unpaidCandidates
      .filter(
        (m) => m.monthIdx === targetMonthIdx || (m.monthIdx >= startIdx && m.expectedFee > 0)
      )
      .map((m) => m.monthIdx);
    setSelectedMonths(next);
  };

  const totalSelectedAmount = selectedMonths.reduce((sum, mIdx) => {
    const found = yearSummary.months[mIdx];
    return sum + (found ? found.expectedFee : 0);
  }, 0);

  const selectedSpan = formatMonthsSpan(selectedMonths, year);
  const hasMultipleSelected = selectedMonths.length > 1;
  const skippedEarlierUnpaid = studentStartMonthInYear > 0 &&
    unpaidPriorMonths.some((m) => m.monthIdx < studentStartMonthInYear);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full flex flex-col max-h-[92dvh] overflow-hidden border border-slate-200 animate-fadeIn">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white px-4 py-3.5 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 text-white shadow-sm flex-shrink-0">
              <CalendarCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base truncate">
                Mark Unpaid Months Up To {targetMonthName}?
              </h3>
              <p className="text-[11px] text-slate-300 truncate">
                #{serialNumber} • <span className="font-malayalam">{resident.name}</span> ({resident.permanentId})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 space-y-3 flex-1 min-h-0 overflow-y-auto text-xs">
          <p className="text-slate-600 leading-relaxed">
            You clicked <strong className="text-slate-900">{targetMonthName} {year}</strong>, and there{' '}
            {unpaidPriorMonths.length === 1 ? 'is 1 earlier unpaid month' : `are ${unpaidPriorMonths.length} earlier unpaid months`} in {year}.
            Confirm which months should be marked as <strong className="text-emerald-700">Paid</strong>:
          </p>

          {skippedEarlierUnpaid && (
            <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-2 text-[11px] text-blue-900">
              <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
              <span>
                Student enrollment starts from{' '}
                <strong>{MONTH_NAMES[studentStartMonthInYear]} {year}</strong>, so earlier month(s) before{' '}
                {MONTH_SHORT_NAMES[studentStartMonthInYear]} are unchecked by default. Tap any month below if needed.
              </span>
            </div>
          )}

          {/* Quick Selection Helpers */}
          <div className="flex items-center justify-between flex-wrap gap-1.5">
            <span className="font-bold text-slate-700 text-[11px]">
              Select Months ({year}):
            </span>
            <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-bold">
              <button
                type="button"
                onClick={() => selectFromMonth(0)}
                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 cursor-pointer"
              >
                All (Jan–{targetMonthShort})
              </button>
              {studentStartMonthInYear > 0 && (
                <button
                  type="button"
                  onClick={() => selectFromMonth(studentStartMonthInYear)}
                  className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 cursor-pointer"
                >
                  From {MONTH_SHORT_NAMES[studentStartMonthInYear]}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedMonths([targetMonthIdx])}
                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 cursor-pointer"
              >
                Only {targetMonthShort}
              </button>
            </div>
          </div>

          {/* Month Chips Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {candidateMonths.map((m) => {
              const isPaid = m.paid;
              const isTarget = m.monthIdx === targetMonthIdx;
              const isSelected = selectedMonths.includes(m.monthIdx);

              if (isPaid) {
                return (
                  <div
                    key={m.monthKey}
                    className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-center opacity-80"
                    title="Already paid"
                  >
                    <div className="text-[11px] font-bold text-emerald-800 flex items-center justify-center gap-1">
                      <Check className="w-3 h-3" />
                      <span>{MONTH_SHORT_NAMES[m.monthIdx]}</span>
                    </div>
                    <div className="text-[10px] text-emerald-700 font-semibold">
                      Paid ₹{m.paidAmount}
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => toggleMonth(m.monthIdx)}
                  className={`p-2 rounded-xl border text-center transition cursor-pointer relative ${
                    isTarget
                      ? 'bg-emerald-700 border-emerald-800 text-white shadow-sm'
                      : isSelected
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-2xs'
                      : 'bg-slate-50 border-slate-300 text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-[11px] font-extrabold flex items-center justify-center gap-1">
                    {isSelected && <Check className="w-3 h-3" />}
                    <span>{MONTH_SHORT_NAMES[m.monthIdx]}</span>
                  </div>
                  <div
                    className={`text-[10px] font-semibold mt-0.5 ${
                      isTarget
                        ? 'text-emerald-100'
                        : isSelected
                        ? 'text-emerald-700'
                        : 'text-slate-400'
                    }`}
                  >
                    {m.isExemptNoFee ? 'No Fee (₹0)' : `₹${m.expectedFee}`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pinned Footer Actions */}
        <div className="bg-slate-100 px-4 py-3 border-t border-slate-200 space-y-2 flex-shrink-0">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 font-semibold">
              Selected ({selectedMonths.length} {selectedMonths.length === 1 ? 'Month' : 'Months'}):
            </span>
            <span className="font-extrabold text-emerald-800 text-sm">
              {selectedSpan} • {formatCurrency(totalSelectedAmount)}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => onConfirmSelected(selectedMonths)}
              className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold text-xs shadow cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {hasMultipleSelected
                  ? `Mark ${selectedMonths.length} Months (${formatCurrency(totalSelectedAmount)})`
                  : `Mark ${targetMonthShort} (${formatCurrency(targetMonthInfo.expectedFee)})`}
              </span>
            </button>

            {hasMultipleSelected && (
              <button
                type="button"
                onClick={onConfirmSingle}
                className="py-2 px-3 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold text-xs shadow cursor-pointer whitespace-nowrap"
              >
                Only {targetMonthShort} ({formatCurrency(targetMonthInfo.expectedFee)})
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
