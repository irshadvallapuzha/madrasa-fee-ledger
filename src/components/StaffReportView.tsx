import React, { useMemo, useState } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { LedgerEntry, MONTH_NAMES } from '../types';
import type { ReceiptData } from './modals/ReceiptModal';
import {
  formatCurrency,
  getAvailableReportYears,
  getCurrentCalendarDefaults,
  getEntryYearBreakdown,
  getReconciledLedgerEntries,
  isEntryForCollector,
  isUpiEntry,
  matchesMonthAndYearFilter,
  searchLedgerReceipts,
  sortEntriesByDateOrder,
  splitEntriesCashAndUpi,
} from '../utils/feeCalculator';
import {
  FileSpreadsheet,
  Users,
  IndianRupee,
  Clock,
  CheckCircle2,
  Eye,
  Printer,
  Search,
  Receipt,
  X,
  Info,
} from 'lucide-react';

interface StaffReportViewProps {
  onOpenStaffReportModal: (collectorName?: string) => void;
  onOpenReceipt?: (data: ReceiptData) => void;
}

export const StaffReportView: React.FC<StaffReportViewProps> = ({
  onOpenStaffReportModal,
  onOpenReceipt,
}) => {
  const {
    ledgerEntries,
    residents,
    collectors,
    years,
    selectedYear,
    getMemberSerialForYear,
  } = useMadrasa();

  const reconciledEntries = useMemo(
    () => getReconciledLedgerEntries(ledgerEntries, residents, getMemberSerialForYear),
    [ledgerEntries, residents, getMemberSerialForYear]
  );

  const reportYears = useMemo(
    () => getAvailableReportYears(years, reconciledEntries),
    [years, reconciledEntries]
  );

  const calendarDefaults = useMemo(
    () => getCurrentCalendarDefaults(reportYears, selectedYear),
    [reportYears, selectedYear]
  );

  const [monthFilter, setMonthFilter] = useState<string>(calendarDefaults.defaultMonth);
  const [yearFilter, setYearFilter] = useState<string>(calendarDefaults.defaultYear);
  const [receiptSearch, setReceiptSearch] = useState<string>('');
  const [modeFilter, setModeFilter] = useState<'ALL' | 'Cash' | 'UPI'>('ALL');
  const [settledCollectorIds, setSettledCollectorIds] = useState<Record<string, boolean>>({});

  const residentById = useMemo(() => {
    const map = new Map<string, typeof residents[number]>();
    residents.forEach((r) => map.set(r.id, r));
    return map;
  }, [residents]);

  const periodEntries = useMemo(() => {
    return sortEntriesByDateOrder(
      reconciledEntries.filter((entry) =>
        matchesMonthAndYearFilter(entry, monthFilter, yearFilter)
      )
    );
  }, [reconciledEntries, monthFilter, yearFilter]);

  const activeFilterYearNum = yearFilter !== 'ALL' ? Number(yearFilter) : null;

  // Cross-year receipts dated in another year (e.g. 2027) that include fees for activeFilterYearNum
  const crossYearOtherDateStats = useMemo(() => {
    if (!activeFilterYearNum || monthFilter !== 'ALL') return { count: 0, portionAmount: 0 };
    let count = 0;
    let portionAmount = 0;
    reconciledEntries.forEach((entry) => {
      if (entry.year === activeFilterYearNum) return;
      const split = getEntryYearBreakdown(entry, residentById.get(entry.residentId));
      const match = split.byYear.find((b) => b.year === activeFilterYearNum);
      if (match) {
        count += 1;
        portionAmount += match.amount;
      }
    });
    return { count, portionAmount };
  }, [activeFilterYearNum, monthFilter, reconciledEntries, residentById]);

  const filteredReceiptEntries = useMemo(() => {
    const hasSearch = receiptSearch.trim().length > 0;
    const base = hasSearch
      ? searchLedgerReceipts(reconciledEntries, receiptSearch)
      : periodEntries;
    if (modeFilter === 'Cash') return base.filter((e) => !isUpiEntry(e));
    if (modeFilter === 'UPI') return base.filter((e) => isUpiEntry(e));
    return base;
  }, [reconciledEntries, periodEntries, receiptSearch, modeFilter]);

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
      const { cashTotal, upiTotal } = splitEntriesCashAndUpi(entries);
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
        cashAmount: cashTotal,
        upiAmount: upiTotal,
        isSettled: isMarkedSettled,
      };
    });
  }, [collectors, periodEntries, settledCollectorIds]);

  const totalCollected = useMemo(
    () => periodEntries.reduce((sum, e) => sum + e.amount, 0),
    [periodEntries]
  );

  const periodModeTotals = useMemo(
    () => splitEntriesCashAndUpi(periodEntries),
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

  const handleOpenEntryReceipt = (entry: LedgerEntry) => {
    if (!onOpenReceipt) return;
    const resident = residentById.get(entry.residentId);
    onOpenReceipt({
      receiptNo: entry.receiptNo || 'N/A',
      receiptBook: entry.receiptBook || 'Book',
      collector: entry.collectorUsthad || 'Collector',
      residentName: resident?.name || entry.residentName,
      folio: `${entry.year || selectedYear}/#${entry.slNo || resident?.serialNumber || ''} (${entry.permanentId || resident?.permanentId || ''})`,
      monthsSpan: entry.monthsCovered || entry.collectionMonth,
      amount: entry.amount,
      date: entry.date,
      paymentMode: entry.paymentMode,
      refNo: entry.refNo,
      residentId: entry.residentId,
      residentPhone: resident?.phone,
      permanentId: entry.permanentId || resident?.permanentId,
    });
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
          <div className="mt-1.5 flex items-center gap-2 flex-wrap text-[11px] font-bold tabular-nums">
            <span className="text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
              Cash: {formatCurrency(periodModeTotals.cashTotal)}
            </span>
            <span className="text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-md">
              UPI: {formatCurrency(periodModeTotals.upiTotal)}
            </span>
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

      {/* Cross-Year Clarity Notice when viewing a single year */}
      {crossYearOtherDateStats.count > 0 && activeFilterYearNum && (
        <div className="bg-amber-50 border border-amber-200 text-amber-950 rounded-2xl px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start sm:items-center gap-2">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <span>
              <strong>{crossYearOtherDateStats.count} receipt(s)</strong> dated in another year also include{' '}
              <strong className="tabular-nums">{formatCurrency(crossYearOtherDateStats.portionAmount)}</strong> for {activeFilterYearNum} months. Switch to <strong>All Years</strong> or search the receipt number below to view them together.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMonthFilter('ALL');
              setYearFilter('ALL');
            }}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs cursor-pointer shrink-0"
          >
            Show All Collections
          </button>
        </div>
      )}

      {/* Collector Settlement Register */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>
                Collector Settlement Register (FORM SCR-{yearFilter === 'ALL' ? 'ALL' : yearFilter})
              </span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Showing{' '}
              <strong className="text-slate-800">
                {monthFilter === 'ALL' ? 'All Months' : monthFilter}{' '}
                {yearFilter === 'ALL' ? '(All Years)' : yearFilter}
              </strong>{' '}
              — select Month, Year, or &quot;All&quot; to inspect any collection period.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-end gap-2.5 flex-wrap w-full sm:w-auto">
            <div>
              <label
                htmlFor="staff-view-month-filter"
                className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
              >
                Month
              </label>
              <select
                id="staff-view-month-filter"
                aria-label="Filter staff collection report by month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="w-full min-h-[40px] sm:min-h-0 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
              >
                <option value="ALL">All Months</option>
                {MONTH_NAMES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="staff-view-year-filter"
                className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
              >
                Year
              </label>
              <select
                id="staff-view-year-filter"
                aria-label="Filter staff collection report by year"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="w-full min-h-[40px] sm:min-h-0 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-800 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
              >
                <option value="ALL">All Years</option>
                {reportYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            {(monthFilter !== 'ALL' || yearFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setMonthFilter('ALL');
                  setYearFilter('ALL');
                }}
                className="col-span-2 sm:col-span-1 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-bold cursor-pointer transition"
              >
                All Collections
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenStaffReportModal('ALL')}
              className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl sm:rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer transition shadow-xs"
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-center">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">Cash</div>
                  <div className="text-xs font-extrabold text-emerald-700 tabular-nums mt-0.5">
                    {formatCurrency(row.cashAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">UPI / GPay</div>
                  <div className="text-xs font-extrabold text-teal-700 tabular-nums mt-0.5">
                    {formatCurrency(row.upiAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">Receipts</div>
                  <div className="text-xs font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {row.receiptCount} ({row.familiesCount} fam)
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">Total</div>
                  <div className="text-xs font-extrabold text-slate-900 tabular-nums mt-0.5">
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
                <th className="py-3 px-4">Collector</th>
                <th className="py-3 px-4">Book &amp; Receipt</th>
                <th className="py-3 px-4 text-center">Receipts</th>
                <th className="py-3 px-4 text-right">Cash</th>
                <th className="py-3 px-4 text-right">UPI</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-center">Status</th>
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
                    <span className="text-slate-600"> · {row.receiptRange} (Next #{row.collector.currentReceiptNo})</span>
                  </td>
                  <td className="py-3.5 px-4 text-center font-semibold text-slate-800 tabular-nums">
                    {row.receiptCount} <span className="text-[11px] text-slate-500">({row.familiesCount})</span>
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold text-emerald-700 tabular-nums">
                    {formatCurrency(row.cashAmount)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-bold text-teal-700 tabular-nums">
                    {formatCurrency(row.upiAmount)}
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

      {/* Receipt Lookup & Entries Register (Search Receipt #, Book #, or Member across all years) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>Receipt Search &amp; Entries ({filteredReceiptEntries.length})</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {receiptSearch.trim()
                ? 'Searching across all years by Receipt #, Book #, Sl #, or Member Name.'
                : 'Search any receipt number across all years, or browse receipts in the selected period.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 w-full sm:w-auto">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1 sm:hidden">
                Payment Mode
              </span>
              <div className="grid grid-cols-3 sm:inline-flex bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs font-semibold shrink-0 w-full sm:w-auto">
                {(['ALL', 'Cash', 'UPI'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setModeFilter(mode)}
                    className={`min-h-[38px] sm:min-h-0 px-2.5 py-1 rounded-lg cursor-pointer transition ${
                      modeFilter === mode
                        ? 'bg-white text-emerald-700 shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode === 'ALL' ? 'All' : mode}
                  </button>
                ))}
              </div>
            </div>
            <div className="w-full sm:w-72">
              <label
                htmlFor="staff-view-receipt-search"
                className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1 sm:hidden"
              >
                Search Receipt / Ref / Name
              </label>
              <div className="relative w-full">
                <Search
                  className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="staff-view-receipt-search"
                  type="text"
                  aria-label="Search Receipt Number, Ref Number, Book Number, Sl Number, or Member Name"
                  placeholder="Receipt #, Ref #, Book 25, Sl #93..."
                  value={receiptSearch}
                  onChange={(e) => setReceiptSearch(e.target.value)}
                  className="w-full min-h-[42px] sm:min-h-[38px] pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {receiptSearch && (
                  <button
                    type="button"
                    aria-label="Clear receipt search"
                    onClick={() => setReceiptSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 cursor-pointer p-1"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Receipt Cards (< md) */}
        <div className="md:hidden p-3 space-y-2.5 bg-slate-50/70">
          {filteredReceiptEntries.length > 0 ? (
            filteredReceiptEntries.slice(0, 60).map((entry) => {
              const split = getEntryYearBreakdown(entry, residentById.get(entry.residentId));
              return (
                <div
                  key={`mob-rcpt-${entry.id}`}
                  className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-xs bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-lg tabular-nums">
                      {entry.receiptBook} / #{entry.receiptNo}
                    </span>
                    <span className="font-extrabold text-sm text-slate-900 tabular-nums">
                      {formatCurrency(entry.amount)}
                    </span>
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 font-malayalam text-sm">
                      #{entry.slNo} · {entry.residentName}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {entry.monthsCovered} · {entry.date}
                    </div>
                    {(entry.paymentMode === 'UPI' || entry.refNo) && (
                      <div className="text-[11px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-md px-2 py-0.5 inline-block mt-1 font-mono">
                        {entry.paymentMode || 'UPI'}{entry.refNo ? ` · Ref: ${entry.refNo}` : ''}
                      </div>
                    )}
                    {split.isCrossYear && (
                      <div className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5 inline-block mt-1 tabular-nums">
                        {split.byYear.map((b) => `${b.year}: ₹${b.amount} (${b.monthsCount}m)`).join(' · ')}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs text-slate-600">
                    <span className="truncate font-medium">{entry.collectorUsthad}</span>
                    {onOpenReceipt && (
                      <button
                        type="button"
                        onClick={() => handleOpenEntryReceipt(entry)}
                        className="min-h-[36px] px-3 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-600 font-bold text-xs cursor-pointer shrink-0"
                      >
                        Receipt
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="py-10 text-center text-slate-600 text-xs bg-white rounded-2xl border border-slate-200">
              No receipts match your search or selected filter.
            </div>
          )}
        </div>

        {/* Desktop Receipt Table (md+) */}
        <div className="hidden md:block overflow-x-auto max-h-[420px]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold tracking-wider border-b border-slate-200 sticky top-0 z-10">
              <tr>
                <th className="py-3 px-4">Book / Receipt #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Sl # &amp; Member Name</th>
                <th className="py-3 px-4">Months Paid</th>
                <th className="py-3 px-4">Collector</th>
                <th className="py-3 px-4 text-right">Amount</th>
                {onOpenReceipt && <th className="py-3 px-4 text-right">Slip</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReceiptEntries.length > 0 ? (
                filteredReceiptEntries.slice(0, 120).map((entry) => {
                  const split = getEntryYearBreakdown(entry, residentById.get(entry.residentId));
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/90 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap tabular-nums">
                        {entry.receiptBook} / #{entry.receiptNo}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 tabular-nums">
                        {entry.date}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 mr-1.5 font-mono tabular-nums">
                          #{entry.slNo}
                        </span>
                        {entry.permanentId && (
                          <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-mono mr-1.5">
                            {entry.permanentId}
                          </span>
                        )}
                        <span className="font-semibold text-slate-900 font-malayalam">
                          {entry.residentName}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{entry.monthsCovered}</div>
                        {split.isCrossYear && (
                          <div className="text-[11px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                            {split.byYear.map((b) => `${b.year}: ₹${b.amount} (${b.monthsCount}m)`).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-700 font-medium">
                        <div>{entry.collectorUsthad}</div>
                        {(entry.paymentMode === 'UPI' || entry.refNo) && (
                          <div className="text-[10px] font-mono text-teal-700 font-semibold">
                            {entry.paymentMode || 'UPI'}{entry.refNo ? ` · Ref: ${entry.refNo}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-extrabold text-slate-900 whitespace-nowrap tabular-nums">
                        {formatCurrency(entry.amount)}
                      </td>
                      {onOpenReceipt && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenEntryReceipt(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-600 font-semibold text-xs cursor-pointer transition"
                          >
                            <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>View</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={onOpenReceipt ? 7 : 6} className="py-10 text-center text-slate-600">
                    No receipts match your search or selected filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
