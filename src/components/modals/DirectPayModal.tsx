import React, { useState, useMemo } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { MONTH_NAMES, MONTH_SHORT_NAMES, Resident } from '../../types';
import {
  YearMonthItem,
  calculateMonthlyFee,
  findDuplicateRefEntry,
  formatCurrency,
  formatCrossYearMonthsSpan,
  getEnrolledStudentsForYear,
  getFeeRuleForYear,
  getReconciledLedgerEntries,
  getSelectablePayYears,
  normalizeSortedYearMonths,
} from '../../utils/feeCalculator';
import {
  X,
  CreditCard,
  Search,
  User,
  Banknote,
  Smartphone,
} from 'lucide-react';
import { UpiQrCard } from '../UpiQrCard';
import { resolveCollectorUpiDetails } from '../../utils/upiQr';

interface DirectPayModalProps {
  isOpen: boolean;
  onClose: () => void;
  preSelectedResident?: Resident | null;
  onShowReceipt: (receiptData: any) => void;
}

export const DirectPayModal: React.FC<DirectPayModalProps> = ({
  isOpen,
  onClose,
  preSelectedResident,
  onShowReceipt,
}) => {
  const {
    residents,
    collectors,
    ledgerEntries,
    feeRules,
    years,
    selectedYear,
    currentUser,
    getMemberSerialForYear,
    recordPayment,
    updateCollector,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [targetResidentId, setTargetResidentId] = useState<string>(
    preSelectedResident ? preSelectedResident.id : ''
  );
  const payYears = useMemo(() => getSelectablePayYears(years), [years]);
  const [payYear, setPayYear] = useState<number>(selectedYear);
  const [selectedMonths, setSelectedMonths] = useState<YearMonthItem[]>([]);

  // Default collector to current logged in usthad or first collector
  const defaultCol = useMemo(() => {
    if (currentUser.role === 'usthad' && currentUser.collectorId) {
      return collectors.find((c) => c.id === currentUser.collectorId) || collectors[0];
    }
    return collectors[0];
  }, [currentUser, collectors]);

  const [collectorId, setCollectorId] = useState<string>(defaultCol?.id || '');
  const [receiptBook, setReceiptBook] = useState<string>(defaultCol?.receiptBook || 'Book #1');
  const [receiptSheet, setReceiptSheet] = useState<string>(
    defaultCol?.currentReceiptNo ? String(defaultCol.currentReceiptNo) : '101'
  );
  const [date, setDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI'>('Cash');
  const [refNo, setRefNo] = useState<string>('');

  const duplicateRefMatch = useMemo(() => {
    if (paymentMode !== 'UPI' || refNo.trim().length < 4) return undefined;
    const reconciled = getReconciledLedgerEntries(ledgerEntries, residents, getMemberSerialForYear);
    return findDuplicateRefEntry(reconciled, refNo);
  }, [paymentMode, ledgerEntries, residents, getMemberSerialForYear, refNo]);

  React.useEffect(() => {
    if (!isOpen) return;
    setTargetResidentId(preSelectedResident ? preSelectedResident.id : '');
    setSearchQuery('');
    setSelectedMonths([]);
    setPaymentMode('Cash');
    setRefNo('');
    const active = collectors.find((c) => c.id === collectorId) || defaultCol;
    if (active) {
      setCollectorId(active.id);
      setReceiptBook(active.receiptBook);
      setReceiptSheet(String(active.currentReceiptNo));
    }
  }, [isOpen, preSelectedResident, defaultCol]);

  React.useEffect(() => {
    if (!isOpen) return;
    const active = collectors.find((c) => c.id === collectorId) || defaultCol;
    if (active) {
      setReceiptBook(active.receiptBook);
      setReceiptSheet(String(active.currentReceiptNo));
    }
  }, [collectors, collectorId, defaultCol, isOpen]);

  const handleCollectorChange = (colId: string) => {
    setCollectorId(colId);
    const col = collectors.find((c) => c.id === colId);
    if (col) {
      setReceiptBook(col.receiptBook);
      setReceiptSheet(String(col.currentReceiptNo));
    }
  };

  const selectedResident = useMemo(() => {
    if (!targetResidentId) return null;
    return residents.find((r) => r.id === targetResidentId) || null;
  }, [residents, targetResidentId]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    const matches = residents.filter((r) => {
      const yearSerial = getMemberSerialForYear(r, payYear).toString();
      return (
        yearSerial.includes(q) ||
        r.serialNumber.toString().includes(q) ||
        r.permanentId.toLowerCase().includes(q) ||
        r.formattedSerial.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.englishName && r.englishName.toLowerCase().includes(q)) ||
        (r.houseName && r.houseName.toLowerCase().includes(q))
      );
    });
    return matches.sort((a, b) => {
      const aExact =
        getMemberSerialForYear(a, payYear).toString() === q ||
        a.serialNumber.toString() === q;
      const bExact =
        getMemberSerialForYear(b, payYear).toString() === q ||
        b.serialNumber.toString() === q;
      if (aExact && !bExact) return -1;
      if (!aExact && bExact) return 1;
      return getMemberSerialForYear(a, payYear) - getMemberSerialForYear(b, payYear);
    });
  }, [residents, searchQuery, payYear]);

  const totalAmount = useMemo(() => {
    if (!selectedResident) return 0;
    return selectedMonths.reduce((sum, item) => {
      const { fee } = calculateMonthlyFee(selectedResident, item.year, item.monthIdx, feeRules);
      return sum + fee;
    }, 0);
  }, [selectedResident, selectedMonths, feeRules]);

  if (!isOpen) return null;

  const toggleMonth = (mIdx: number) => {
    const exists = selectedMonths.some(
      (i) => i.year === payYear && i.monthIdx === mIdx
    );
    if (exists) {
      setSelectedMonths(
        selectedMonths.filter((i) => !(i.year === payYear && i.monthIdx === mIdx))
      );
    } else {
      setSelectedMonths(
        normalizeSortedYearMonths([...selectedMonths, { year: payYear, monthIdx: mIdx }])
      );
    }
  };

  const currentYearSerial = selectedResident
    ? getMemberSerialForYear(selectedResident, payYear)
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedResident || selectedMonths.length === 0) return;

    const col = collectors.find((c) => c.id === collectorId);
    const collectorName = col ? col.name : 'Usthad Collection';
    const expectedSheetNo = col ? col.currentReceiptNo : 1;
    const enteredSheetNum = parseInt(receiptSheet, 10);

    if (!isNaN(enteredSheetNum) && enteredSheetNum !== expectedSheetNo) {
      const confirmProceed = window.confirm(
        `⚠️ Receipt Sheet Sequence Notice:\n\nExpected sequential sheet is #${expectedSheetNo}, but you entered #${enteredSheetNum}.\n\nDo you want to proceed with sheet #${enteredSheetNum}?`
      );
      if (!confirmProceed) return;
    }

    const cleanBook = receiptBook.trim() || (col?.receiptBook || 'Book #1');
    if (isAdmin && col && cleanBook !== col.receiptBook && cleanBook !== 'Hard Copy') {
      updateCollector(col.id, { receiptBook: cleanBook });
    }

    const res = recordPayment({
      residentId: selectedResident.id,
      year: payYear,
      monthIndices: selectedMonths.map((i) => i.monthIdx),
      yearMonths: selectedMonths,
      collectorName,
      receiptBook: cleanBook,
      receiptSheet,
      date,
      paymentMode,
      refNo: refNo.trim() || undefined,
    });

    onClose();

    onShowReceipt({
      receiptNo: res.receiptSheet,
      receiptBook: cleanBook,
      collector: collectorName,
      residentName: selectedResident.name,
      folio: `${payYear}/#${currentYearSerial} (${selectedResident.permanentId})`,
      monthsSpan: res.monthsSpan,
      amount: res.totalAmount,
      date,
      paymentMode: res.paymentMode,
      refNo: res.refNo,
      justRecorded: true,
      residentId: selectedResident.id,
      residentPhone: selectedResident.phone,
      permanentId: selectedResident.permanentId,
    });
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      {/* Container constrained to max 88vh with flex-col so header & close button always remain in view */}
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full flex flex-col max-h-[88vh] overflow-hidden border border-slate-200 animate-fadeIn">
        {/* Modal Header (Fixed at top, always visible) */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-4 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">Direct Pay Desk</h3>
              <p className="text-[11px] text-slate-400">
                Instant Multi-Month Collection & Receipt Slip
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1 text-xs">
          {/* Search / Resident Selector */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Select Member:
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Search Sl #, ID, or Name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim() && searchResults.length > 0) {
                    e.preventDefault();
                    setTargetResidentId(searchResults[0].id);
                    setSearchQuery('');
                    setSelectedMonths([]);
                  }
                }}
                autoFocus={!selectedResident}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-2" />
              {searchQuery.trim() && (
                <div className="absolute top-full left-0 right-0 mt-1 max-h-40 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg z-30">
                  {searchResults.length > 0 ? (
                    searchResults.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setTargetResidentId(r.id);
                          setSearchQuery('');
                          setSelectedMonths([]);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-emerald-50 border-b border-slate-100 flex items-center justify-between"
                      >
                        <span className="font-bold text-emerald-900">
                          #{getMemberSerialForYear(r, payYear)} ({r.permanentId}) - {r.name}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {getEnrolledStudentsForYear(r, payYear).length} Students
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="p-3 text-center text-xs text-slate-500">
                      No members matched
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Selected Member Display Card */}
            {selectedResident && (
              <div className="mt-2 p-2.5 bg-slate-100 border border-slate-200 rounded-xl flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="font-mono font-bold text-slate-900 text-xs">
                      Sl #{currentYearSerial}
                    </span>
                    <span className="font-mono text-[10px] bg-slate-900 text-emerald-400 px-1.5 py-0.2 rounded font-semibold border border-slate-800">
                      {selectedResident.permanentId}
                    </span>
                  </div>
                  <span className="font-extrabold text-slate-900 font-malayalam text-sm">
                    {selectedResident.name}
                  </span>
                  {selectedResident.englishName && (
                    <span className="text-xs text-slate-500 ml-1.5">
                      ({selectedResident.englishName})
                    </span>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-teal-800 block">
                    {getEnrolledStudentsForYear(selectedResident, payYear).length > 0
                      ? `${getEnrolledStudentsForYear(selectedResident, payYear).length} Students (₹${getFeeRuleForYear(payYear, feeRules).studentFee}/std)`
                      : selectedResident.exemptMahalluFee
                      ? 'No Mahallu Fee (₹0)'
                      : `Mahallu Rate (₹${getFeeRuleForYear(payYear, feeRules).mahalluFee})`}
                  </span>
                  {selectedResident.houseName && (
                    <span className="text-[10px] text-slate-500">{selectedResident.houseName}</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {selectedResident ? (
            <>
              {/* Year Switcher (Keeps selected months across years!) */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <label className="text-xs font-bold text-slate-700 block">Fee Year:</label>
              <span className="text-[10px] text-slate-500">
                Switch year to add multiple years in 1 receipt
              </span>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {payYears.map((y) => {
                const countInYear = selectedMonths.filter((i) => i.year === y).length;
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setPayYear(y)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      payYear === y
                        ? 'bg-slate-900 text-emerald-400 border-slate-900 shadow-xs'
                        : countInYear > 0
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                        : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {y}
                    {countInYear > 0 ? ` (${countInYear})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Month Picker Buttons */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-slate-700">
                Choose {payYear} Months:
              </span>
              <div className="flex items-center gap-2">
                {selectedMonths.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedMonths([])}
                    className="text-[11px] text-red-600 hover:underline font-semibold cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const unpaids = MONTH_NAMES.map((_, i) => i)
                      .filter(
                        (i) =>
                          !selectedResident.months[`${MONTH_NAMES[i]} ${payYear}`]?.paid &&
                          calculateMonthlyFee(selectedResident, payYear, i, feeRules).fee > 0
                      )
                      .map((mIdx) => ({ year: payYear, monthIdx: mIdx }));
                    const otherYears = selectedMonths.filter((i) => i.year !== payYear);
                    setSelectedMonths(normalizeSortedYearMonths([...otherYears, ...unpaids]));
                  }}
                  className="text-[11px] text-emerald-700 hover:underline font-semibold cursor-pointer"
                >
                  All Unpaid ({payYear})
                </button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {MONTH_SHORT_NAMES.map((mShort, idx) => {
                const monthKey = `${MONTH_NAMES[idx]} ${payYear}`;
                const isPaid = selectedResident.months[monthKey]?.paid;
                const isChecked = selectedMonths.some(
                  (i) => i.year === payYear && i.monthIdx === idx
                );
                const { fee, isExemptNoFee } = calculateMonthlyFee(
                  selectedResident,
                  payYear,
                  idx,
                  feeRules
                );

                return (
                  <button
                    key={mShort}
                    type="button"
                    disabled={isPaid}
                    onClick={() => toggleMonth(idx)}
                    className={`p-1.5 rounded-lg text-center border text-xs font-bold transition flex flex-col items-center ${
                      isPaid
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                        : isChecked
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm ring-2 ring-emerald-300'
                        : isExemptNoFee
                        ? 'bg-slate-50 text-slate-400 border-slate-200'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    <span>{mShort}</span>
                    <span className="text-[10px] font-normal">
                      {isPaid ? 'Paid' : isExemptNoFee ? 'No Fee' : `₹${fee}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Total Banner */}
          <div className="bg-slate-900 text-white p-3 rounded-xl flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase font-bold text-emerald-400 block tracking-wider">
                Total Collection Amount
              </span>
              <span className="text-xs text-slate-300">
                {selectedMonths.length > 0
                  ? formatCrossYearMonthsSpan(selectedMonths)
                  : 'Select months above'}
              </span>
            </div>
            <div className="text-2xl font-black text-emerald-400">
              {formatCurrency(totalAmount)}
            </div>
          </div>

          {/* Collector, Payment Mode (Cash vs UPI QR) & Receipt Details */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="col-span-2">
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <label className="font-semibold text-slate-700 block">
                  Collector Usthad:
                </label>
                {(() => {
                  const activeCol = collectors.find((c) => c.id === collectorId) || defaultCol;
                  const u = resolveCollectorUpiDetails(activeCol);
                  if (!u.upiId && !u.gpayPhone) return null;
                  return (
                    <span className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                      {u.upiId || `GPay: ${u.gpayPhone}`}
                    </span>
                  );
                })()}
              </div>
              {isAdmin ? (
                <select
                  aria-label="Select Collector Usthad"
                  value={collectorId}
                  onChange={(e) => handleCollectorChange(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-1.5 text-xs font-medium"
                >
                  {collectors.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.receiptBook})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="w-full bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 flex items-center justify-between select-none">
                  <span className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{defaultCol?.name || currentUser.name}</span>
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                    {defaultCol?.receiptBook || currentUser.assignedBook}
                  </span>
                </div>
              )}
            </div>

            {/* Cash vs UPI Selector — selecting UPI automatically shows this collector's QR */}
            <div className="col-span-2">
              <span className="font-semibold text-slate-700 block mb-1">Payment Mode:</span>
              <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setPaymentMode('Cash')}
                  className={`py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMode === 'Cash'
                      ? 'bg-white text-emerald-700 shadow-2xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cash</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMode('UPI')}
                  className={`py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMode === 'UPI'
                      ? 'bg-white text-emerald-700 shadow-2xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>UPI</span>
                </button>
              </div>
            </div>

            {paymentMode === 'UPI' && (
              <div className="col-span-2">
                <UpiQrCard
                  collector={collectors.find((c) => c.id === collectorId) || defaultCol}
                  amount={totalAmount}
                  note={
                    selectedMonths.length > 0
                      ? `Sl ${currentYearSerial ?? selectedResident.serialNumber} ${formatCrossYearMonthsSpan(selectedMonths)}`
                      : undefined
                  }
                  compact
                />
              </div>
            )}

            <div>
              <label className="font-semibold text-slate-700 block mb-0.5">
                Receipt Book:
              </label>
              <input
                type="text"
                required
                readOnly={!isAdmin}
                value={receiptBook}
                onChange={(e) => setReceiptBook(e.target.value)}
                className={`w-full border rounded-lg p-1.5 text-xs font-semibold ${
                  !isAdmin
                    ? 'bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed select-none'
                    : 'bg-slate-50 border-slate-300'
                }`}
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-0.5">
                Sheet No:
              </label>
              <input
                type="text"
                required
                value={receiptSheet}
                onChange={(e) => setReceiptSheet(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-1.5 text-xs font-bold text-emerald-900"
              />
              {(() => {
                const col = collectors.find((c) => c.id === collectorId);
                const expectedSheetNo = col ? col.currentReceiptNo : 1;
                const enteredSheetNum = parseInt(receiptSheet, 10);
                const hasMismatch = !isNaN(enteredSheetNum) && enteredSheetNum !== expectedSheetNo;

                if (hasMismatch) {
                  return (
                    <div className="mt-1 text-[9px] leading-tight text-rose-800 bg-rose-50 p-1 rounded border border-rose-200">
                      {enteredSheetNum > expectedSheetNo
                        ? `⚠️ Skip warning: Expected #${expectedSheetNo}`
                        : `⚠️ Lower sheet: Expected #${expectedSheetNo}`}
                    </div>
                  );
                }
                if (!isNaN(enteredSheetNum)) {
                  return (
                    <div className="mt-0.5 text-[9px] text-emerald-700 font-medium">
                      ✓ Sequential #{expectedSheetNo}
                    </div>
                  );
                }
                return null;
              })()}
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-0.5">
                Payment Date:
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-1.5 text-xs"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-0.5">
                {paymentMode === 'UPI' ? 'Ref / Reg No (UPI / UTR):' : 'Ref No / Note (Optional):'}
              </label>
              <input
                type="text"
                maxLength={120}
                placeholder={
                  paymentMode === 'UPI'
                    ? 'Last 4–6 digits or full Ref/Reg No'
                    : 'Optional ref no...'
                }
                value={refNo}
                onChange={(e) => setRefNo(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-1.5 text-xs font-mono"
              />
            </div>
            {paymentMode === 'UPI' && (
              <div className="col-span-2 space-y-1">
                <p className="text-[10px] text-slate-600 leading-snug">
                  Already paid via GPay earlier? Enter the last 4–6 digits or full Ref/Reg No to print on receipt.
                </p>
                {duplicateRefMatch && (
                  <div className="text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    ⚠️ Ref &quot;{refNo.trim()}&quot; already exists on Receipt #{duplicateRefMatch.receiptNo} (Sl #{duplicateRefMatch.slNo} · {duplicateRefMatch.date}).
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="w-1/3 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={selectedMonths.length === 0}
              className={`w-2/3 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                selectedMonths.length > 0
                  ? 'bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white shadow-md shadow-emerald-950/20'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              Record Payment ({formatCurrency(totalAmount)})
            </button>
          </div>
            </>
          ) : (
            <div className="py-6 px-4 text-center bg-slate-50 border border-slate-200 rounded-xl">
              <Search className="w-7 h-7 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-800 mb-1">
                Search for a Member Above
              </p>
              <p className="text-xs text-slate-500 mb-4">
                Enter a Serial Number (Sl #), Permanent ID, or Member Name to select months and record payment.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-slate-600 hover:bg-white transition cursor-pointer"
              >
                Close
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
