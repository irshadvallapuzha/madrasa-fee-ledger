import React, { useState, useMemo, useRef } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { MONTH_NAMES } from '../../types';
import {
  formatCurrency,
  getAvailableReportYears,
  getCurrentCalendarDefaults,
  getEntryYearBreakdown,
  getLiveCollectorBook,
  getLocalDateString,
  getReconciledLedgerEntries,
  isEntryForCollector,
  isUpiEntry,
  matchesMonthAndYearFilter,
  searchLedgerReceipts,
  splitEntriesCashAndUpi,
} from '../../utils/feeCalculator';
import {
  buildCollectionReportText,
  shareAsText,
  shareOrDownloadPdfFromElement,
} from '../../utils/shareReportUtils';
import { ShareFormatActions } from '../ShareFormatActions';
import {
  X,
  Printer,
  FileSpreadsheet,
  Building2,
  Search,
} from 'lucide-react';

interface UsthadReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const UsthadReportModal: React.FC<UsthadReportModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    ledgerEntries,
    residents,
    collectors,
    years,
    currentUser,
    selectedYear,
    institutionProfile,
    getMemberSerialForYear,
  } = useMadrasa();

  const liveAssignedBook = useMemo(
    () => getLiveCollectorBook(collectors, currentUser),
    [collectors, currentUser]
  );

  const todayStr = useMemo(() => getLocalDateString(), []);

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

  const [periodFilter, setPeriodFilter] = useState<'month_year' | 'today' | 'custom'>('month_year');
  const [monthFilter, setMonthFilter] = useState<string>(calendarDefaults.defaultMonth);
  const [yearFilter, setYearFilter] = useState<string>(calendarDefaults.defaultYear);
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [customEndDate, setCustomEndDate] = useState<string>(todayStr);
  const [receiptSearch, setReceiptSearch] = useState<string>('');
  const reportBodyRef = useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setPeriodFilter('month_year');
      setMonthFilter(calendarDefaults.defaultMonth);
      setYearFilter(calendarDefaults.defaultYear);
    }
  }, [isOpen, calendarDefaults]);

  const residentById = useMemo(() => {
    const map = new Map<string, typeof residents[number]>();
    residents.forEach((r) => map.set(r.id, r));
    return map;
  }, [residents]);

  // Filter entries for this Usthad (searching across all years when a search query is typed)
  const usthadEntries = useMemo(() => {
    const hasSearch = receiptSearch.trim().length > 0;
    const base = reconciledEntries.filter((entry) => {
      if (!isEntryForCollector(entry, currentUser)) return false;

      if (hasSearch) {
        return true;
      }

      if (periodFilter === 'today') {
        return entry.date === todayStr;
      }
      if (periodFilter === 'custom') {
        if (!customStartDate || !customEndDate) return true;
        return entry.date >= customStartDate && entry.date <= customEndDate;
      }
      return matchesMonthAndYearFilter(entry, monthFilter, yearFilter);
    });
    return hasSearch ? searchLedgerReceipts(base, receiptSearch) : base;
  }, [
    reconciledEntries,
    currentUser,
    periodFilter,
    todayStr,
    monthFilter,
    yearFilter,
    customStartDate,
    customEndDate,
    receiptSearch,
  ]);

  const totalAmount = useMemo(() => {
    return usthadEntries.reduce((sum, e) => sum + e.amount, 0);
  }, [usthadEntries]);

  const modeSplit = useMemo(
    () => splitEntriesCashAndUpi(usthadEntries),
    [usthadEntries]
  );

  const uniqueFamiliesReached = useMemo(() => {
    return new Set(usthadEntries.map((e) => e.residentId)).size;
  }, [usthadEntries]);

  const periodLabel =
    periodFilter === 'today'
      ? `Today (${todayStr})`
      : periodFilter === 'custom'
      ? `${customStartDate} to ${customEndDate}`
      : monthFilter === 'ALL' && yearFilter === 'ALL'
      ? 'All Months (All Years)'
      : monthFilter === 'ALL'
      ? `All Months (${yearFilter})`
      : yearFilter === 'ALL'
      ? `${monthFilter} (All Years)`
      : `${monthFilter} ${yearFilter}`;

  const handlePrint = () => {
    window.print();
  };

  const handleShareText = async () => {
    const text = buildCollectionReportText({
      institutionProfile,
      title: 'USTHAD COLLECTION SETTLEMENT REPORT',
      periodLabel,
      collectorLabel: `${currentUser.name} (${liveAssignedBook})`,
      totalAmount,
      cashTotal: modeSplit.cashTotal,
      upiTotal: modeSplit.upiTotal,
      totalFamilies: uniqueFamiliesReached,
      rows: usthadEntries.map((e) => ({
        slNo: e.slNo,
        permanentId: e.permanentId,
        residentName: e.residentName,
        receiptBook: e.receiptBook,
        receiptNo: e.receiptNo,
        date: e.date,
        monthsCovered: e.monthsCovered,
        paymentMode: e.paymentMode,
        refNo: e.refNo,
        amount: e.amount,
      })),
    });
    await shareAsText({
      title: `${currentUser.name} Collection Report (${periodLabel})`,
      text,
    });
  };

  const handleSharePdf = async () => {
    if (!reportBodyRef.current) return;
    const safeName = (currentUser.name || 'Collector').replace(/[^a-zA-Z0-9]+/g, '_');
    await shareOrDownloadPdfFromElement({
      element: reportBodyRef.current,
      fileName: `${safeName}_Collection_${selectedYear}.pdf`,
      title: `${currentUser.name} Collection Report (${periodLabel})`,
      mode: 'share',
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white print:fixed print:inset-0">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh] print:max-h-none print:shadow-none print:border-none print:rounded-none">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-3.5 sm:p-4 flex items-center justify-between print:hidden flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-2">
                <span>USTHAD COLLECTION REPORT</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-mono border border-emerald-400/30">
                  {liveAssignedBook}
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Collector: <strong className="text-white">{currentUser.name}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ShareFormatActions
              label="Share"
              onShareText={handleShareText}
              onSharePdf={handleSharePdf}
            />
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-emerald-600 text-white text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer ml-1"
              title="Close Report"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter Toolbar (Hidden when printing) */}
        <div className="bg-slate-50 border-b border-slate-200 px-3 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 print:hidden text-xs flex-shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-slate-700">Filter:</span>
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-300 p-1 bg-white shadow-sm w-full sm:w-auto">
                <select
                  aria-label="Filter collector report by month"
                  value={monthFilter}
                  onChange={(e) => {
                    setPeriodFilter('month_year');
                    setMonthFilter(e.target.value);
                  }}
                  className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <option value="ALL">All Months</option>
                  {MONTH_NAMES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter collector report by year"
                  value={yearFilter}
                  onChange={(e) => {
                    setPeriodFilter('month_year');
                    setYearFilter(e.target.value);
                  }}
                  className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-md text-xs font-bold text-slate-800 tabular-nums cursor-pointer"
                >
                  <option value="ALL">All Years</option>
                  {reportYears.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setPeriodFilter('month_year');
                    setMonthFilter('ALL');
                    setYearFilter('ALL');
                  }}
                  className={`px-2 py-1 rounded-md font-semibold text-[11px] sm:text-xs transition cursor-pointer ${
                    periodFilter === 'month_year' && monthFilter === 'ALL' && yearFilter === 'ALL'
                      ? 'bg-emerald-800 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodFilter('today')}
                  className={`px-2 py-1 rounded-md font-semibold text-[11px] sm:text-xs transition cursor-pointer ${
                    periodFilter === 'today'
                      ? 'bg-emerald-800 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodFilter('custom')}
                  className={`px-2 py-1 rounded-md font-semibold text-[11px] sm:text-xs transition cursor-pointer ${
                    periodFilter === 'custom'
                      ? 'bg-emerald-800 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Custom Range
                </button>
              </div>
            </div>

            {/* Custom Range Inputs (Full visible row on mobile phones) */}
            {periodFilter === 'custom' && (
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto bg-emerald-50/70 sm:bg-transparent p-2 sm:p-0 rounded-lg border border-emerald-200 sm:border-0">
                <div className="flex flex-col sm:flex-row sm:items-center gap-1">
                  <span className="text-[10px] sm:text-[11px] text-slate-600 font-bold">From:</span>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="w-full sm:w-auto px-2 py-1.5 sm:py-0.5 bg-white border border-slate-300 rounded text-xs font-mono text-slate-900"
                  />
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-1">
                  <span className="text-[10px] sm:text-[11px] text-slate-600 font-bold">To:</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="w-full sm:w-auto px-2 py-1.5 sm:py-0.5 bg-white border border-slate-300 rounded text-xs font-mono text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <div className="relative flex items-center flex-1 sm:flex-initial sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search receipt number or member in Usthad report"
                placeholder="Search Receipt # or Name..."
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
                className="w-full pl-8 pr-7 py-1 bg-white border border-slate-300 rounded-md text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
              {receiptSearch && (
                <button
                  type="button"
                  aria-label="Clear receipt search"
                  onClick={() => setReceiptSearch('')}
                  className="absolute right-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <span className="text-[11px] text-slate-500 shrink-0">
              Showing <strong>{usthadEntries.length}</strong> collections
            </span>
          </div>
        </div>

        {/* Printable Document Body */}
        <div
          ref={reportBodyRef}
          className="p-6 sm:p-8 overflow-y-auto flex-1 font-serif text-slate-900 print:p-4 print:overflow-visible"
        >
          {/* Institutional Header */}
          <div className="border-b-2 border-emerald-950 pb-4 mb-5 text-center">
            <div className="flex items-center justify-center gap-2 mb-1">
              {institutionProfile.logoUrl ? (
                <img
                  src={institutionProfile.logoUrl}
                  alt={institutionProfile.institutionName}
                  className="w-8 h-8 rounded-lg object-cover border border-emerald-300"
                />
              ) : (
                <Building2 className="w-6 h-6 text-emerald-800 print:text-black" />
              )}
              <h1 className="text-xl sm:text-2xl font-black tracking-wide text-emerald-950 print:text-black uppercase">
                {institutionProfile.institutionName}
              </h1>
            </div>
            <p className="text-xs font-sans text-slate-600 uppercase tracking-widest font-bold">
              REG NO: {institutionProfile.regNo} • {institutionProfile.address || institutionProfile.place}
            </p>
            <div className="mt-2 inline-block px-3 py-1 bg-emerald-50 border border-emerald-200 rounded font-sans text-xs font-bold text-emerald-950 uppercase print:border-black">
              USTHAD COLLECTION & SETTLEMENT STATEMENT
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-4 text-left font-sans text-xs bg-slate-50 p-3 rounded-lg border border-slate-200 print:bg-white print:border-black">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Collector Usthad:</span>
                <span className="font-bold text-slate-900 text-sm">{currentUser.name}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Receipt Book:</span>
                <span className="font-bold font-mono text-emerald-800 print:text-black">{liveAssignedBook}</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Statement Period:</span>
                <span className="font-bold text-slate-900">
                  {periodLabel}
                </span>
              </div>
            </div>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6 font-sans">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center print:border-black">
              <span className="text-[10px] uppercase font-bold text-emerald-800 block">Total Collected</span>
              <span className="text-xl font-black text-emerald-950 font-mono tabular-nums">
                {formatCurrency(totalAmount)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white border border-emerald-300 text-center print:border-black">
              <span className="text-[10px] uppercase font-bold text-emerald-700 block">
                Cash ({modeSplit.cashCount})
              </span>
              <span className="text-xl font-black text-emerald-900 font-mono tabular-nums">
                {formatCurrency(modeSplit.cashTotal)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-center print:border-black">
              <span className="text-[10px] uppercase font-bold text-teal-800 block">
                UPI / GPay ({modeSplit.upiCount})
              </span>
              <span className="text-xl font-black text-teal-950 font-mono tabular-nums">
                {formatCurrency(modeSplit.upiTotal)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-center print:border-black">
              <span className="text-[10px] uppercase font-bold text-blue-900 block">Receipts / Families</span>
              <span className="text-lg font-black text-blue-950 font-mono tabular-nums">
                {usthadEntries.length} / {uniqueFamiliesReached}
              </span>
            </div>
          </div>

          {/* Collection Ledger Table */}
          <table className="w-full text-left text-xs font-sans border-collapse mb-8">
            <thead>
              <tr className="border-b-2 border-slate-900 bg-slate-100 print:bg-transparent text-[11px] font-bold uppercase">
                <th className="py-2 px-2 w-10">Sl</th>
                <th className="py-2 px-2 w-24">Book / Receipt</th>
                <th className="py-2 px-2 w-24">Date</th>
                <th className="py-2 px-3">Resident / Family Name</th>
                <th className="py-2 px-3">Months Covered</th>
                <th className="py-2 px-3 text-right">Amount (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {usthadEntries.length > 0 ? (
                usthadEntries.map((entry, index) => {
                  const split = getEntryYearBreakdown(entry, residentById.get(entry.residentId));
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="py-2 px-2 font-mono">{index + 1}</td>
                      <td className="py-2 px-2 font-mono font-bold text-emerald-900 print:text-black whitespace-nowrap">
                        {entry.receiptBook} / #{entry.receiptNo}
                      </td>
                      <td className="py-2 px-2 text-slate-600 font-mono text-[11px]">{entry.date}</td>
                      <td className="py-2 px-3">
                        <span className="font-bold text-slate-900 font-malayalam">{entry.residentName}</span>
                        <span className="text-[10px] text-slate-500 ml-1.5 font-mono">
                          (#{entry.slNo})
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-700 text-[11px]">
                        <div>{entry.monthsCovered}</div>
                        {(isUpiEntry(entry) || entry.refNo) && (
                          <div className="text-[10px] font-mono text-teal-700 font-semibold mt-0.5">
                            {entry.paymentMode || 'UPI'}{entry.refNo ? ` · Ref: ${entry.refNo}` : ''}
                          </div>
                        )}
                        {split.isCrossYear && (
                          <div className="text-[10px] text-emerald-800 font-semibold mt-0.5 tabular-nums">
                            {split.byYear.map((b) => `${b.year}: ₹${b.amount}`).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        ₹{entry.amount}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 italic">
                    No payment collections recorded for this period yet.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-900 font-bold bg-slate-50 print:bg-transparent">
                <td colSpan={5} className="py-2.5 px-3 text-right uppercase tracking-wider text-xs">
                  <span className="text-[11px] font-bold text-slate-700 mr-4 normal-case tabular-nums">
                    Cash: {formatCurrency(modeSplit.cashTotal)} · UPI: {formatCurrency(modeSplit.upiTotal)}
                  </span>
                  Grand Total Handover:
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-base font-black text-emerald-950 print:text-black tabular-nums">
                  {formatCurrency(totalAmount)}
                </td>
              </tr>
            </tfoot>
          </table>

          {/* Official 4-Signature Audit Blocks */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-12 mt-8 border-t border-dashed border-slate-300 font-sans text-center text-xs">
            <div className="border-t border-slate-900 pt-2">
              <span className="block font-bold text-slate-900 uppercase text-[10px]">Collector Usthad</span>
              <span className="text-[10px] text-slate-500 font-medium">({currentUser.name.split(' ')[0]})</span>
            </div>
            <div className="border-t border-slate-900 pt-2">
              <span className="block font-bold text-slate-900 uppercase text-[10px]">Sadar Mudarris</span>
              <span className="text-[10px] text-slate-500">Verified</span>
            </div>
            <div className="border-t border-slate-900 pt-2">
              <span className="block font-bold text-slate-900 uppercase text-[10px]">General Secretary</span>
              <span className="text-[10px] text-slate-500">Received</span>
            </div>
            <div className="border-t border-slate-900 pt-2">
              <span className="block font-bold text-slate-900 uppercase text-[10px]">Treasurer / Auditor</span>
              <span className="text-[10px] text-slate-500">Audited</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
