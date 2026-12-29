import React, { useMemo, useState } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES } from '../types';
import { formatCurrency, isEntryForCollector } from '../utils/feeCalculator';
import {
  FileSpreadsheet,
  Users,
  IndianRupee,
  Clock,
  CheckCircle2,
  Eye,
  Printer,
} from 'lucide-react';

interface StaffReportViewProps {
  onOpenStaffReportModal: (collectorName?: string) => void;
}

export const StaffReportView: React.FC<StaffReportViewProps> = ({
  onOpenStaffReportModal,
}) => {
  const { ledgerEntries, collectors, selectedYear, selectedMonthIdx } = useMadrasa();
  const activeMonthName = MONTH_NAMES[selectedMonthIdx];

  const [periodMode, setPeriodMode] = useState<'month' | 'year' | 'all'>('year');
  const [settledCollectorIds, setSettledCollectorIds] = useState<Record<string, boolean>>({});

  const periodEntries = useMemo(() => {
    return ledgerEntries.filter((entry) => {
      if (periodMode === 'month') {
        return entry.year === selectedYear && entry.collectionMonth.startsWith(activeMonthName);
      }
      if (periodMode === 'year') {
        return entry.year === selectedYear;
      }
      return true;
    });
  }, [ledgerEntries, periodMode, selectedYear, activeMonthName]);

  const collectorRows = useMemo(() => {
    return collectors.map((col) => {
      const colUser = {
        id: col.id,
        name: col.name,
        role: 'usthad' as const,
        username: col.username,
        assignedBook: col.receiptBook,
        collectorId: col.id,
      };
      const entries = periodEntries.filter((e) => isEntryForCollector(e, colUser));
      const collectedAmount = entries.reduce((sum, e) => sum + e.amount, 0);
      const familiesCount = new Set(entries.map((e) => e.residentId)).size;
      const numericReceipts = entries
        .map((e) => parseInt(String(e.receiptNo || '').replace(/\D/g, ''), 10))
        .filter((n) => !Number.isNaN(n) && n > 0);
      const receiptRange =
        numericReceipts.length > 0
          ? numericReceipts.length === 1
            ? `#${numericReceipts[0]}`
            : `#${Math.min(...numericReceipts)}–#${Math.max(...numericReceipts)}`
          : '—';
      const isMarkedSettled = collectedAmount === 0 || Boolean(settledCollectorIds[col.id]);

      return {
        collector: col,
        receiptCount: entries.length,
        familiesCount,
        receiptRange,
        collectedAmount,
        isSettled: isMarkedSettled,
      };
    });
  }, [collectors, periodEntries, settledCollectorIds]);

  const totalCollected = useMemo(
    () => periodEntries.reduce((sum, e) => sum + e.amount, 0),
    [periodEntries]
  );

  const activeCollectorsCount = useMemo(
    () => collectorRows.filter((r) => r.receiptCount > 0).length,
    [collectorRows]
  );

  const pendingHandoverTotal = useMemo(
    () =>
      collectorRows
        .filter((r) => !r.isSettled)
        .reduce((sum, r) => sum + r.collectedAmount, 0),
    [collectorRows]
  );

  const toggleSettledStatus = (collectorId: string) => {
    setSettledCollectorIds((prev) => ({
      ...prev,
      [collectorId]: !prev[collectorId],
    }));
  };

  return (
    <div className="space-y-5">
      {/* Top Summary KPI Cards (2x2 mobile grid / 3 col sm+) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600">
              Total Collected
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(totalCollected)}
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-600 tabular-nums">
            {periodEntries.length} receipts recorded
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600">
              Active Collectors
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {activeCollectorsCount} <span className="text-sm font-semibold text-slate-600">/ {collectors.length}</span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-600">
            Active receipt books
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600">
              Pending Handover
            </span>
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(pendingHandoverTotal)}
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-600">
            Tap status pill below when settled
          </div>
        </div>
      </div>

      {/* Collector Settlement Register */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>Collector Settlement Register (FORM SCR-{selectedYear})</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Review staff cash totals or open official FORM SCR-2026 PDF &amp; print sheets.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPeriodMode('month')}
                className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg cursor-pointer transition ${
                  periodMode === 'month'
                    ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {activeMonthName}
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('year')}
                className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg cursor-pointer transition tabular-nums ${
                  periodMode === 'year'
                    ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Year {selectedYear}
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('all')}
                className={`min-h-[38px] sm:min-h-0 px-2.5 py-1.5 rounded-lg cursor-pointer transition ${
                  periodMode === 'all'
                    ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Years
              </button>
            </div>

            <button
              type="button"
              onClick={() => onOpenStaffReportModal('ALL')}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer transition shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>FORM SCR-2026 / PDF</span>
            </button>
          </div>
        </div>

        {/* MOBILE STACKED COLLECTOR CARDS (< md) */}
        <div className="md:hidden p-3 space-y-3 bg-slate-50/70">
          {collectorRows.map((row) => (
            <div
              key={`mob-col-${row.collector.id}`}
              className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-slate-900 truncate">
                    {row.collector.name}
                  </div>
                  <div className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                    {row.collector.receiptBook} · Range: {row.receiptRange}
                  </div>
                </div>

                {row.collectedAmount === 0 ? (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-semibold text-[11px] shrink-0">
                    No Entries
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleSettledStatus(row.collector.id)}
                    className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold text-[11px] border cursor-pointer shrink-0 ${
                      row.isSettled
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    {row.isSettled ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        <span>Settled</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>Pending Handover</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-center">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">Receipts</div>
                  <div className="text-xs font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {row.receiptCount}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">Families</div>
                  <div className="text-xs font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {row.familiesCount}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">Collected</div>
                  <div className="text-xs font-extrabold text-emerald-700 tabular-nums mt-0.5">
                    {formatCurrency(row.collectedAmount)}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenStaffReportModal(row.collector.name)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-600 font-bold text-xs cursor-pointer transition"
              >
                <Eye className="w-4 h-4" aria-hidden="true" />
                <span>View Sheet</span>
              </button>
            </div>
          ))}
        </div>

        {/* DESKTOP COLLECTOR TABLE (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Collector Usthad</th>
                <th className="py-3 px-4">Book &amp; Next Sheet</th>
                <th className="py-3 px-4 text-center">Receipts</th>
                <th className="py-3 px-4 text-center">Families</th>
                <th className="py-3 px-4 text-right">Collected (₹)</th>
                <th className="py-3 px-4 text-center">Settlement Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {collectorRows.map((row) => (
                <tr key={row.collector.id} className="hover:bg-slate-50/90 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900">{row.collector.name}</div>
                    {row.collector.phone && (
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        {row.collector.phone}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap font-mono text-slate-700 tabular-nums">
                    <span className="font-semibold text-slate-900">{row.collector.receiptBook}</span>
                    <span className="text-slate-600"> · Next #{row.collector.currentReceiptNo}</span>
                  </td>
                  <td className="py-3.5 px-4 text-center font-semibold text-slate-800 tabular-nums">
                    {row.receiptCount}
                  </td>
                  <td className="py-3.5 px-4 text-center font-semibold text-slate-800 tabular-nums">
                    {row.familiesCount}
                  </td>
                  <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 tabular-nums">
                    {formatCurrency(row.collectedAmount)}
                  </td>
                  <td className="py-3.5 px-4 text-center whitespace-nowrap">
                    {row.collectedAmount === 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold text-[11px]">
                        No Entries
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleSettledStatus(row.collector.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] border cursor-pointer transition ${
                          row.isSettled
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                        }`}
                        title="Click to toggle Settled / Pending Handover review status"
                      >
                        {row.isSettled ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            <span>Settled</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>Pending Handover</span>
                          </>
                        )}
                      </button>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onOpenStaffReportModal(row.collector.name)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-600 font-semibold text-xs cursor-pointer transition"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View Sheet</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
