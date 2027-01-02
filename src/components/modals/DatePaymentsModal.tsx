import React, { useMemo, useState } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import {
  formatCurrency,
  getLiveCollectorBook,
  getLocalDateString,
  getPaymentsForDate,
  getReconciledLedgerEntries,
} from '../../utils/feeCalculator';
import {
  buildCollectionReportText,
  shareAsText,
  shareCollectionRowsAsPdf,
} from '../../utils/shareReportUtils';
import { ShareFormatActions } from '../ShareFormatActions';
import { X, Calendar, Receipt, Printer, Search } from 'lucide-react';

interface DatePaymentsModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: string;
  onDateChange: (nextDate: string) => void;
}

export const DatePaymentsModal: React.FC<DatePaymentsModalProps> = ({
  isOpen,
  onClose,
  selectedDate,
  onDateChange,
}) => {
  const {
    ledgerEntries,
    residents,
    collectors,
    currentUser,
    institutionProfile,
    getMemberSerialForYear,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const todayStr = useMemo(() => getLocalDateString(), []);
  const [collectorFilter, setCollectorFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const reconciledEntries = useMemo(
    () => getReconciledLedgerEntries(ledgerEntries, residents, getMemberSerialForYear),
    [ledgerEntries, residents, getMemberSerialForYear]
  );

  const baseSummary = useMemo(() => {
    return getPaymentsForDate({
      ledgerEntries: reconciledEntries,
      residents,
      dateStr: selectedDate || todayStr,
      collectorUser: isAdmin ? null : currentUser,
      getMemberSerialForYear,
    });
  }, [
    reconciledEntries,
    residents,
    selectedDate,
    todayStr,
    isAdmin,
    currentUser,
    getMemberSerialForYear,
  ]);

  const filteredRows = useMemo(() => {
    const cleanQ = searchQuery.trim().toLowerCase().replace(/^#/, '');
    return baseSummary.rows.filter((r) => {
      if (
        isAdmin &&
        collectorFilter !== 'ALL' &&
        (r.collectorName || '').trim().toLowerCase() !== collectorFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (!cleanQ) return true;
      const hay = [
        r.receiptNo,
        r.receiptBook,
        `${r.receiptBook}/#${r.receiptNo}`,
        String(r.slNo),
        r.permanentId,
        r.residentName,
        r.collectorName,
        r.monthsCovered,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(cleanQ);
    });
  }, [baseSummary.rows, isAdmin, collectorFilter, searchQuery]);

  const totalAmount = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.amount, 0),
    [filteredRows]
  );

  const familyCount = useMemo(
    () => new Set(filteredRows.map((r) => r.residentId)).size,
    [filteredRows]
  );

  const activeDate = selectedDate || todayStr;

  const formattedDateHeading = useMemo(() => {
    if (!activeDate) return 'Selected Date';
    const [y, m, d] = activeDate.split('-').map(Number);
    if (!y || !m || !d) return activeDate;
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }, [activeDate]);

  if (!isOpen) return null;

  const reportTitle = isAdmin
    ? `DAILY COLLECTION REPORT (${formattedDateHeading.toUpperCase()})`
    : `DAILY COLLECTION BY ${currentUser.name.toUpperCase()}`;

  const collectorLabel = isAdmin
    ? collectorFilter === 'ALL'
      ? 'All Staff Collectors'
      : collectorFilter
    : `${currentUser.name} (${getLiveCollectorBook(collectors, currentUser)})`;

  const shareRows = filteredRows.map((r) => ({
    slNo: r.slNo,
    permanentId: r.permanentId,
    residentName: r.residentName,
    receiptBook: r.receiptBook,
    receiptNo: r.receiptNo,
    date: r.date,
    monthsCovered: r.monthsCovered,
    collectorName: isAdmin ? r.collectorName : undefined,
    amount: r.amount,
  }));

  const handleShareText = async () => {
    const text = buildCollectionReportText({
      institutionProfile,
      title: reportTitle,
      periodLabel: formattedDateHeading,
      collectorLabel,
      totalAmount,
      totalFamilies: familyCount,
      rows: shareRows,
    });
    await shareAsText({
      title: `Daily Collection - ${formattedDateHeading}`,
      text,
    });
  };

  const handleSharePdf = async () => {
    await shareCollectionRowsAsPdf({
      institutionProfile,
      title: reportTitle,
      periodLabel: formattedDateHeading,
      collectorLabel,
      totalAmount,
      totalFamilies: familyCount,
      rows: shareRows,
      fileName: `Daily_Collection_${activeDate}.pdf`,
      mode: 'share',
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 text-white px-4 py-3.5 sm:px-5 flex items-center justify-between border-b border-slate-800 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-600 text-white shadow-sm">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base">
                Payments on {formattedDateHeading}
              </h3>
              <p className="text-[11px] text-emerald-300">
                {filteredRows.length} receipts • {familyCount} families •{' '}
                {formatCurrency(totalAmount)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ShareFormatActions
              compact
              label="Share"
              onShareText={handleShareText}
              onSharePdf={handleSharePdf}
            />
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Date & Collector Controls */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 sm:px-5 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
          <div className="flex items-center gap-2 flex-wrap">
            <label className="font-bold text-slate-700 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-emerald-700" />
              <span>Select Date:</span>
            </label>
            <input
              type="date"
              value={activeDate}
              onChange={(e) => e.target.value && onDateChange(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
            />
            {activeDate !== todayStr && (
              <button
                type="button"
                onClick={() => onDateChange(todayStr)}
                className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold cursor-pointer"
              >
                Today
              </button>
            )}

            {isAdmin && (
              <select
                aria-label="Filter payments by collector"
                value={collectorFilter}
                onChange={(e) => setCollectorFilter(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-800"
              >
                <option value="ALL">All Collectors</option>
                {collectors.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} ({c.receiptBook})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search receipt number or member on date"
                placeholder="Receipt # or Name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-36 sm:w-44 pl-7 pr-6 py-1 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
            <span className="bg-emerald-100 text-emerald-900 px-2.5 py-1 rounded-lg">
              Total: {formatCurrency(totalAmount)}
            </span>
          </div>
        </div>

        {/* Payments Table */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          {filteredRows.length > 0 ? (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-900 text-white text-[11px] uppercase">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Sl # / ID</th>
                    <th className="px-3 py-2">Member Name</th>
                    <th className="px-3 py-2">Months</th>
                    <th className="px-3 py-2">Receipt</th>
                    {isAdmin && <th className="px-3 py-2">Collector</th>}
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2 font-mono">
                        <span className="font-bold text-slate-900">#{row.slNo}</span>
                        {row.permanentId && (
                          <span className="ml-1.5 text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200">
                            {row.permanentId}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-900 font-malayalam">
                        {row.residentName}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{row.monthsCovered}</td>
                      <td className="px-3 py-2 font-mono text-slate-700">
                        {row.receiptNo ? `${row.receiptBook} / #${row.receiptNo}` : row.receiptBook}
                      </td>
                      {isAdmin && (
                        <td className="px-3 py-2 text-slate-700 font-medium">
                          {row.collectorName || '-'}
                        </td>
                      )}
                      <td className="px-3 py-2 text-right font-bold text-emerald-900">
                        {formatCurrency(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-emerald-50 font-extrabold border-t-2 border-emerald-200">
                  <tr>
                    <td
                      colSpan={isAdmin ? 6 : 5}
                      className="px-3 py-2.5 text-right text-emerald-950 uppercase text-[11px]"
                    >
                      Total on {formattedDateHeading} ({filteredRows.length} receipts):
                    </td>
                    <td className="px-3 py-2.5 text-right text-sm text-emerald-900">
                      {formatCurrency(totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center bg-slate-50 rounded-xl border border-slate-200">
              <Receipt className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="font-bold text-slate-700 text-sm">
                No payments recorded on {formattedDateHeading}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Select another date above to check payments received on that day.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
