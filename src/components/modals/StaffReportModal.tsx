import React, { useState, useMemo, useRef } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { MONTH_NAMES } from '../../types';
import {
  formatCurrency,
  getAvailableReportYears,
  getCurrentCalendarDefaults,
  getEntryYearBreakdown,
  getReconciledLedgerEntries,
  isUpiEntry,
  matchesCollectorFilter,
  matchesMonthAndYearFilter,
  searchLedgerReceipts,
  sortEntriesByDateOrder,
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

interface StaffReportModalProps {
  isOpen: boolean;
  initialCollector?: string;
  onClose: () => void;
}

export const StaffReportModal: React.FC<StaffReportModalProps> = ({
  isOpen,
  initialCollector = 'ALL',
  onClose,
}) => {
  const {
    ledgerEntries,
    residents,
    collectors,
    years,
    selectedYear,
    institutionProfile,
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

  const [selectedMonthOnly, setSelectedMonthOnly] = useState<string>(calendarDefaults.defaultMonth);
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>(calendarDefaults.defaultYear);
  const [selectedCollector, setSelectedCollector] = useState<string>(initialCollector);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const reportBodyRef = useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setSelectedCollector(initialCollector || 'ALL');
      setSelectedMonthOnly(calendarDefaults.defaultMonth);
      setSelectedYearFilter(calendarDefaults.defaultYear);
    }
  }, [isOpen, initialCollector, calendarDefaults]);

  const residentById = useMemo(() => {
    const map = new Map<string, typeof residents[number]>();
    residents.forEach((r) => map.set(r.id, r));
    return map;
  }, [residents]);

  const filteredEntries = useMemo(() => {
    const hasSearch = searchQuery.trim().length > 0;
    const base = reconciledEntries.filter((entry) => {
      if (!matchesCollectorFilter(entry, selectedCollector, collectors)) {
        return false;
      }
      if (hasSearch) {
        return true;
      }
      if (selectedDate && (entry.date || '').trim().slice(0, 10) !== selectedDate) {
        return false;
      }
      if (
        !selectedDate &&
        !matchesMonthAndYearFilter(entry, selectedMonthOnly, selectedYearFilter)
      ) {
        return false;
      }
      return true;
    });
    return hasSearch ? searchLedgerReceipts(base, searchQuery) : sortEntriesByDateOrder(base);
  }, [
    reconciledEntries,
    selectedDate,
    selectedMonthOnly,
    selectedYearFilter,
    selectedCollector,
    collectors,
    searchQuery,
  ]);

  const totalAmount = useMemo(() => {
    return filteredEntries.reduce((sum, e) => sum + e.amount, 0);
  }, [filteredEntries]);

  const modeSplit = useMemo(
    () => splitEntriesCashAndUpi(filteredEntries),
    [filteredEntries]
  );

  const uniqueFamiliesReached = useMemo(() => {
    return new Set(filteredEntries.map((e) => e.residentId)).size;
  }, [filteredEntries]);

  const handlePrint = () => {
    window.print();
  };

  const reportPeriodLabel = selectedDate
    ? `Date: ${selectedDate}`
    : selectedMonthOnly === 'ALL' && selectedYearFilter === 'ALL'
    ? 'All Months (All Years)'
    : selectedMonthOnly === 'ALL'
    ? `All Months (${selectedYearFilter})`
    : selectedYearFilter === 'ALL'
    ? `${selectedMonthOnly} (All Years)`
    : `${selectedMonthOnly} ${selectedYearFilter}`;

  const handleShareText = async () => {
    const text = buildCollectionReportText({
      institutionProfile,
      title: `STAFF COLLECTION REPORT (FORM SCR-${selectedYearFilter === 'ALL' ? selectedYear : selectedYearFilter})`,
      periodLabel: reportPeriodLabel,
      collectorLabel: selectedCollector === 'ALL' ? 'All Staff Collectors' : selectedCollector,
      totalAmount,
      cashTotal: modeSplit.cashTotal,
      upiTotal: modeSplit.upiTotal,
      totalFamilies: uniqueFamiliesReached,
      rows: filteredEntries.map((e) => ({
        slNo: e.slNo,
        permanentId: e.permanentId,
        residentName: e.residentName,
        receiptBook: e.receiptBook,
        receiptNo: e.receiptNo,
        date: e.date,
        monthsCovered: e.monthsCovered,
        collectorName: e.collectorUsthad,
        paymentMode: e.paymentMode,
        refNo: e.refNo,
        amount: e.amount,
      })),
    });
    await shareAsText({
      title: `Staff Collection Report (${reportPeriodLabel})`,
      text,
    });
  };

  const handleSharePdf = async () => {
    if (!reportBodyRef.current) return;
    await shareOrDownloadPdfFromElement({
      element: reportBodyRef.current,
      fileName: `Staff_Collection_Report_${selectedYear}.pdf`,
      title: `Staff Collection Report (${selectedYear})`,
      mode: 'share',
    });
  };

  const isSingleCollector = selectedCollector !== 'ALL';
  const selectedCollectorObj = useMemo(() => {
    if (!isSingleCollector) return null;
    const clean = selectedCollector.trim().toLowerCase();
    return collectors.find((c) => c.name.trim().toLowerCase() === clean) || null;
  }, [isSingleCollector, selectedCollector, collectors]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white print:fixed print:inset-0">
      <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh] print:max-h-none print:shadow-none print:border-none print:rounded-none">
        {/* Top Control Bar (Hidden when printing) */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-4 flex items-center justify-between print:hidden border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg flex items-center gap-2">
                <span>FORM SCR-2026</span>
                <span className="text-xs bg-slate-800 text-teal-300 px-2 py-0.5 rounded font-normal border border-slate-700">
                  Staff Collection & Settlement Register
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Official Monthly Settlement & Audit Documentation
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold text-xs transition cursor-pointer shadow"
            >
              <Printer className="w-4 h-4" />
              <span>Print Form</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Close staff report modal"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filters Bar (Hidden when printing) */}
        <div className="bg-slate-50 border-b border-slate-200 p-3 sm:px-6 flex flex-col gap-2.5 text-xs print:hidden">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-end gap-2.5 w-full">
            <div>
              <label
                htmlFor="scr-month-filter"
                className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
              >
                Month
              </label>
              <select
                id="scr-month-filter"
                aria-label="Filter report by month"
                value={selectedMonthOnly}
                disabled={Boolean(selectedDate)}
                onChange={(e) => setSelectedMonthOnly(e.target.value)}
                className="w-full min-h-[38px] sm:min-h-0 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-semibold disabled:opacity-50"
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
                htmlFor="scr-year-filter"
                className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
              >
                Year
              </label>
              <select
                id="scr-year-filter"
                aria-label="Filter report by year"
                value={selectedYearFilter}
                disabled={Boolean(selectedDate)}
                onChange={(e) => setSelectedYearFilter(e.target.value)}
                className="w-full min-h-[38px] sm:min-h-0 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-semibold tabular-nums disabled:opacity-50"
              >
                <option value="ALL">All Years</option>
                {reportYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="scr-date-filter"
                className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
              >
                Date
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="scr-date-filter"
                  type="date"
                  aria-label="Filter report by specific date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full min-h-[38px] sm:min-h-0 bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-slate-800 font-medium"
                />
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate('')}
                    aria-label="Clear selected date"
                    className="min-h-[38px] sm:min-h-0 px-2 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="scr-collector-filter"
                className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
              >
                Collector
              </label>
              <select
                id="scr-collector-filter"
                aria-label="Filter report by Collector Usthad"
                value={selectedCollector}
                onChange={(e) => setSelectedCollector(e.target.value)}
                className="w-full min-h-[38px] sm:min-h-0 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 font-semibold"
              >
                <option value="ALL">All Collectors</option>
                {collectors.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} ({c.receiptBook})
                  </option>
                ))}
              </select>
            </div>

            <div className="col-span-2 sm:flex-1 sm:min-w-[200px]">
              <label
                htmlFor="scr-search-filter"
                className="block text-[10px] font-bold uppercase tracking-wide text-slate-600 mb-1"
              >
                Search Receipt / Ref / Name
              </label>
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" aria-hidden="true" />
                <input
                  id="scr-search-filter"
                  type="text"
                  aria-label="Search receipt number, ref number, book, or member in report"
                  placeholder="Receipt #, Ref #, Book, Name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-h-[38px] sm:min-h-0 pl-8 pr-7 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear report search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 flex items-center justify-between sm:justify-end text-slate-600 text-xs sm:pb-1.5">
              <span>
                Showing <strong className="text-slate-900">{filteredEntries.length}</strong> receipts
              </span>
            </div>
          </div>
        </div>

        {/* PRINTABLE DOCUMENT BODY */}
        <div
          ref={reportBodyRef}
          className="p-6 sm:p-8 overflow-y-auto flex-1 text-slate-800 print:overflow-visible print:p-4"
        >
          {/* Official Letterhead Header */}
          <div className="text-center pb-4 border-b-2 border-emerald-900 mb-6">
            <div className="flex items-center justify-center gap-3 mb-1">
              {institutionProfile.logoUrl ? (
                <img
                  src={institutionProfile.logoUrl}
                  alt={institutionProfile.institutionName}
                  className="w-9 h-9 rounded-lg object-cover border border-emerald-300"
                />
              ) : (
                <Building2 className="w-8 h-8 text-emerald-800" />
              )}
              <h2 className="text-xl sm:text-2xl font-black text-emerald-950 font-serif tracking-wide uppercase">
                {institutionProfile.institutionName}
              </h2>
            </div>
            <div className="text-xs font-semibold text-slate-600 tracking-wider uppercase">
              REGISTRATION NO: {institutionProfile.regNo} • {institutionProfile.address || institutionProfile.place}
            </div>
            <div className="mt-2 inline-block bg-emerald-900 text-white font-bold text-xs uppercase px-4 py-1 rounded-full tracking-wider print:bg-emerald-900 print:text-white">
              FORM SCR-2026: STAFF COLLECTION & SETTLEMENT REGISTER
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Generated: {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })} • Period: {reportPeriodLabel}
            </div>

            {isSingleCollector && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-4 text-left text-xs bg-slate-50 p-3 rounded-xl border border-slate-200 print:bg-white print:border-slate-400">
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">
                    Collector
                  </span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    {selectedCollectorObj?.name || selectedCollector}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">
                    Receipt Book
                  </span>
                  <span className="font-bold font-mono text-emerald-800 print:text-black">
                    {selectedCollectorObj?.receiptBook || 'Assigned Book'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[10px] uppercase font-bold">
                    Statement Period
                  </span>
                  <span className="font-bold text-slate-900">{reportPeriodLabel}</span>
                </div>
              </div>
            )}
          </div>

          {/* KPI Summary Cards on Document */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="border border-emerald-300 bg-emerald-50/60 p-3 rounded-xl print:border-slate-300">
              <span className="text-[10px] uppercase font-bold text-emerald-800 block">
                Total Collection
              </span>
              <span className="text-xl font-black text-emerald-950 tabular-nums">
                {formatCurrency(totalAmount)}
              </span>
            </div>
            <div className="border border-emerald-200 bg-white p-3 rounded-xl print:border-slate-300">
              <span className="text-[10px] uppercase font-bold text-emerald-700 block">
                Cash Total ({modeSplit.cashCount})
              </span>
              <span className="text-xl font-black text-emerald-900 tabular-nums">
                {formatCurrency(modeSplit.cashTotal)}
              </span>
            </div>
            <div className="border border-teal-300 bg-teal-50/60 p-3 rounded-xl print:border-slate-300">
              <span className="text-[10px] uppercase font-bold text-teal-800 block">
                UPI / GPay ({modeSplit.upiCount})
              </span>
              <span className="text-xl font-black text-teal-950 tabular-nums">
                {formatCurrency(modeSplit.upiTotal)}
              </span>
            </div>
            <div className="border border-blue-200 bg-blue-50/60 p-3 rounded-xl print:border-slate-300">
              <span className="text-[10px] uppercase font-bold text-blue-800 block">
                Receipts / Families
              </span>
              <span className="text-lg font-black text-blue-950 tabular-nums">
                {filteredEntries.length} / {uniqueFamiliesReached}
              </span>
            </div>
          </div>

          {/* Ledger Table */}
          <div className="overflow-x-auto mb-6">
            <table className="w-full text-left text-xs border border-slate-300">
              <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300 text-[11px]">
                <tr>
                  <th className="py-2.5 px-3 border-r border-slate-300">Receipt #</th>
                  <th className="py-2.5 px-3 border-r border-slate-300">Date</th>
                  <th className="py-2.5 px-3 border-r border-slate-300">Sl &amp; Name</th>
                  <th className="py-2.5 px-3 border-r border-slate-300">Months Paid</th>
                  <th className="py-2.5 px-3 border-r border-slate-300">Students / Tier</th>
                  {!isSingleCollector && (
                    <th className="py-2.5 px-3 border-r border-slate-300">Collector</th>
                  )}
                  <th className="py-2.5 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredEntries.length > 0 ? (
                  filteredEntries.map((entry) => {
                    const split = getEntryYearBreakdown(entry, residentById.get(entry.residentId));
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50 print:hover:bg-transparent">
                        <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {entry.receiptBook} / #{entry.receiptNo}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 whitespace-nowrap text-slate-600 tabular-nums">
                          {entry.date}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200">
                          <span className="font-bold text-emerald-950 mr-1.5 font-mono">
                            #{entry.slNo}
                          </span>
                          {entry.permanentId && (
                            <span className="text-[10px] bg-slate-100 px-1 py-0.2 rounded font-mono mr-1.5 text-slate-600">
                              {entry.permanentId}
                            </span>
                          )}
                          <span className="font-medium text-slate-900 font-malayalam">
                            {entry.residentName}
                          </span>
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 font-medium text-slate-800">
                          <div>{entry.monthsCovered}</div>
                          {split.isCrossYear && (
                            <div className="text-[10px] text-emerald-800 font-semibold mt-0.5 tabular-nums">
                              {split.byYear.map((b) => `${b.year}: ₹${b.amount}`).join(' · ')}
                            </div>
                          )}
                          {isSingleCollector && (isUpiEntry(entry) || entry.refNo) && (
                            <div className="text-[10px] font-mono text-teal-700 font-semibold mt-0.5">
                              {entry.paymentMode || 'UPI'}{entry.refNo ? ` · Ref: ${entry.refNo}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 text-slate-600 text-[11px]">
                          {entry.studentDetails}
                        </td>
                        {!isSingleCollector && (
                          <td className="py-2 px-3 border-r border-slate-200 text-slate-700 whitespace-nowrap font-medium">
                            <div>{entry.collectorUsthad}</div>
                            {(isUpiEntry(entry) || entry.refNo) && (
                              <div className="text-[10px] font-mono text-teal-700 font-semibold">
                                {entry.paymentMode || 'UPI'}{entry.refNo ? ` · Ref: ${entry.refNo}` : ''}
                              </div>
                            )}
                          </td>
                        )}
                        <td className="py-2 px-3 text-right font-bold text-slate-900 whitespace-nowrap tabular-nums">
                          ₹{entry.amount}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={isSingleCollector ? 6 : 7} className="py-8 text-center text-slate-500 italic">
                      No collection entries recorded for the selected filter.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-slate-100 font-black text-slate-900 border-t-2 border-slate-400">
                <tr>
                  <td colSpan={isSingleCollector ? 5 : 6} className="py-3 px-3 text-right uppercase tracking-wider text-xs">
                    <span className="text-[11px] font-bold text-slate-700 mr-4 normal-case tabular-nums">
                      Cash: {formatCurrency(modeSplit.cashTotal)} · UPI: {formatCurrency(modeSplit.upiTotal)}
                    </span>
                    Grand Total Settlement:
                  </td>
                  <td className="py-3 px-3 text-right text-sm text-emerald-950 font-black tabular-nums">
                    {formatCurrency(totalAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Official Signatures Section */}
          <div className="pt-10 grid grid-cols-4 gap-4 text-center text-xs text-slate-700 print:pt-16">
            <div>
              <div className="border-b border-slate-400 pb-1 mb-2 font-semibold">
                {selectedCollector !== 'ALL' ? selectedCollector : 'Collector Usthad'}
              </div>
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">
                Collector Signature
              </span>
            </div>
            <div>
              <div className="border-b border-slate-400 pb-1 mb-2 font-semibold">
                Sadar Mudarris
              </div>
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">
                Principal Verification
              </span>
            </div>
            <div>
              <div className="border-b border-slate-400 pb-1 mb-2 font-semibold">
                General Secretary
              </div>
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">
                Management Committee
              </span>
            </div>
            <div>
              <div className="border-b border-slate-400 pb-1 mb-2 font-semibold">
                Treasurer
              </div>
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">
                Cash Settled & Received
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
