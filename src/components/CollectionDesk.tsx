import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import {
  MONTH_NAMES,
  MONTH_SHORT_NAMES,
  CLASSES_LIST,
} from '../types';
import {
  YearMonthItem,
  calculateMonthlyFee,
  calculateYearlySummary,
  findDuplicateRefEntry,
  formatCurrency,
  formatCrossYearMonthsSpan,
  formatStudentTimelineLabel,
  getFeeRuleForYear,
  getReconciledLedgerEntries,
  getSelectablePayYears,
  getStudentsForYear,
  normalizeSortedYearMonths,
  resolveFullReceiptForMonthPayment,
  studentExistsInEarlierYear,
} from '../utils/feeCalculator';
import { ReceiptData } from './modals/ReceiptModal';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Plus,
  Trash2,
  Calendar,
  CreditCard,
  CheckCircle,
  CheckCircle2,
  Receipt,
  History,
  Phone,
  Home,
  User,
  Edit2,
  X,
  Banknote,
  Smartphone,
  Calculator,
  BookOpen,
} from 'lucide-react';
import { StudentInlineEditor } from './StudentInlineEditor';
import { UpiQrCard } from './UpiQrCard';
import { resolveCollectorUpiDetails } from '../utils/upiQr';

interface CollectionDeskProps {
  onShowReceipt: (receiptData: ReceiptData) => void;
  onOpenEditResident: (residentId: string) => void;
  onOpenProfile?: () => void;
  onOpenDuesLookup?: (residentId: string) => void;
}

export const CollectionDesk: React.FC<CollectionDeskProps> = ({
  onShowReceipt,
  onOpenEditResident,
  onOpenProfile,
  onOpenDuesLookup,
}) => {
  const {
    residents,
    collectors,
    ledgerEntries,
    feeRules,
    years,
    selectedYear,
    selectedMonthIdx,
    selectedResidentId,
    setSelectedResidentId,
    currentUser,
    getMemberSerialForYear,
    recordPayment,
    deletePayment,
    addStudent,
    updateStudent,
    toggleStudentStatus,
    restartStudent,
    deleteStudent,
    updateResident,
    updateCollector,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const paymentDeskRef = useRef<HTMLDivElement>(null);

  // Schedule & payment year state (defaults to header selectedYear, supports multi-year collection)
  const payYears = useMemo(() => getSelectablePayYears(years), [years]);
  const [scheduleYear, setScheduleYear] = useState<number>(selectedYear);
  const [selectedMonthsToPay, setSelectedMonthsToPay] = useState<YearMonthItem[]>([]);

  // Col 1: Add new student inline form state
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentClass, setNewStudentClass] = useState<string>('Class 1');
  const [newStudentStartMonth, setNewStudentStartMonth] = useState<number>(0);
  const [newStudentStartYear, setNewStudentStartYear] = useState<number>(selectedYear);
  const [isAddingStudent, setIsAddingStudent] = useState(false);

  // Edit / Stop / Restart student state
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [stoppingStudentId, setStoppingStudentId] = useState<string | null>(null);
  const [stopMonth, setStopMonth] = useState<number>(selectedMonthIdx);
  const [stopYear, setStopYear] = useState<number>(selectedYear);
  const [restartingStudentId, setRestartingStudentId] = useState<string | null>(null);
  const [restartMonth, setRestartMonth] = useState<number>(selectedMonthIdx);
  const [restartYear, setRestartYear] = useState<number>(selectedYear);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);
  const [previewStudentPhoto, setPreviewStudentPhoto] = useState<{
    name: string;
    className: string;
    photoUrl: string;
  } | null>(null);

  useEffect(() => {
    setScheduleYear(selectedYear);
    setNewStudentStartMonth(0);
    setNewStudentStartYear(selectedYear);
    setStopMonth(selectedMonthIdx);
    setStopYear(selectedYear);
    setRestartMonth(selectedMonthIdx);
    setRestartYear(selectedYear);
  }, [selectedYear, selectedMonthIdx]);

  useEffect(() => {
    setEditingStudentId(null);
    setStoppingStudentId(null);
    setRestartingStudentId(null);
    setConfirmDeleteStudentId(null);
    setPreviewStudentPhoto(null);
    setSelectedMonthsToPay([]);
  }, [selectedResidentId]);

  // Default collector to current logged-in Usthad or first collector
  const defaultCol = useMemo(() => {
    if (currentUser.role === 'usthad' && currentUser.collectorId) {
      return collectors.find((c) => c.id === currentUser.collectorId) || collectors[0];
    }
    return collectors[0];
  }, [currentUser, collectors]);

  const [selectedCollectorId, setSelectedCollectorId] = useState<string>(defaultCol?.id || '');
  const [receiptBook, setReceiptBook] = useState<string>(defaultCol?.receiptBook || 'Book #1');
  const [receiptSheet, setReceiptSheet] = useState<string>(
    defaultCol?.currentReceiptNo ? String(defaultCol.currentReceiptNo) : '101'
  );
  const [paymentDate, setPaymentDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI'>('Cash');
  const [paymentNote, setPaymentNote] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const active = collectors.find((c) => c.id === selectedCollectorId) || defaultCol;
    if (active) {
      if (!selectedCollectorId) setSelectedCollectorId(active.id);
      setReceiptBook(active.receiptBook);
      setReceiptSheet(String(active.currentReceiptNo));
    }
  }, [defaultCol, collectors, selectedCollectorId]);

  const handleCollectorChange = (colId: string) => {
    setSelectedCollectorId(colId);
    const col = collectors.find((c) => c.id === colId);
    if (col) {
      setReceiptBook(col.receiptBook);
      setReceiptSheet(String(col.currentReceiptNo));
    }
  };

  const currentResident = useMemo(() => {
    if (!selectedResidentId) return null;
    return residents.find((r) => r.id === selectedResidentId) || null;
  }, [residents, selectedResidentId]);

  const sortedByYearSerial = useMemo(() => {
    return residents
      .slice()
      .sort(
        (a, b) =>
          getMemberSerialForYear(a, selectedYear) - getMemberSerialForYear(b, selectedYear)
      );
  }, [residents, selectedYear, getMemberSerialForYear]);

  const reconciledEntries = useMemo(
    () => getReconciledLedgerEntries(ledgerEntries, residents, getMemberSerialForYear),
    [ledgerEntries, residents, getMemberSerialForYear]
  );

  const currentIndexInList = useMemo(() => {
    if (!currentResident) return -1;
    return sortedByYearSerial.findIndex((r) => r.id === currentResident.id);
  }, [sortedByYearSerial, currentResident]);

  const handlePrevResident = () => {
    if (currentIndexInList > 0) {
      setSelectedResidentId(sortedByYearSerial[currentIndexInList - 1].id);
    }
  };

  const handleNextResident = () => {
    if (currentIndexInList >= 0 && currentIndexInList < sortedByYearSerial.length - 1) {
      setSelectedResidentId(sortedByYearSerial[currentIndexInList + 1].id);
    }
  };

  const yearlySummaryForSchedule = useMemo(() => {
    if (!currentResident) return null;
    return calculateYearlySummary(currentResident, scheduleYear, feeRules);
  }, [currentResident, scheduleYear, feeRules]);

  const yearlySummaryForSelectedYear = useMemo(() => {
    if (!currentResident) return null;
    return calculateYearlySummary(currentResident, selectedYear, feeRules);
  }, [currentResident, selectedYear, feeRules]);

  const activeMonthCalculation = useMemo(() => {
    if (!currentResident) return null;
    return calculateMonthlyFee(currentResident, selectedYear, selectedMonthIdx, feeRules);
  }, [currentResident, selectedYear, selectedMonthIdx, feeRules]);

  const unpaidMonthIndices = useMemo(() => {
    if (!currentResident) return [];
    const indices: number[] = [];
    for (let m = 0; m < 12; m++) {
      const monthKey = `${MONTH_NAMES[m]} ${scheduleYear}`;
      const calc = calculateMonthlyFee(currentResident, scheduleYear, m, feeRules);
      if (!currentResident.months[monthKey]?.paid && calc.fee > 0) {
        indices.push(m);
      }
    }
    return indices;
  }, [currentResident, scheduleYear, feeRules]);

  const multiMonthTotal = useMemo(() => {
    if (!currentResident) return 0;
    return selectedMonthsToPay.reduce((sum, item) => {
      const { fee } = calculateMonthlyFee(currentResident, item.year, item.monthIdx, feeRules);
      return sum + fee;
    }, 0);
  }, [currentResident, selectedMonthsToPay, feeRules]);

  const toggleMonthSelection = (mIdx: number) => {
    const exists = selectedMonthsToPay.some(
      (i) => i.year === scheduleYear && i.monthIdx === mIdx
    );
    if (exists) {
      setSelectedMonthsToPay(
        selectedMonthsToPay.filter((i) => !(i.year === scheduleYear && i.monthIdx === mIdx))
      );
    } else {
      setSelectedMonthsToPay(
        normalizeSortedYearMonths([
          ...selectedMonthsToPay,
          { year: scheduleYear, monthIdx: mIdx },
        ])
      );
    }
  };

  const replaceCurrentYearSelections = (indices: number[]) => {
    const otherYears = selectedMonthsToPay.filter((i) => i.year !== scheduleYear);
    const next = indices.map((mIdx) => ({ year: scheduleYear, monthIdx: mIdx }));
    setSelectedMonthsToPay(normalizeSortedYearMonths([...otherYears, ...next]));
  };

  const selectUpToCurrent = () => {
    const valid = unpaidMonthIndices.filter((idx) => idx <= selectedMonthIdx);
    replaceCurrentYearSelections(valid);
  };

  const selectNext3 = () => replaceCurrentYearSelections(unpaidMonthIndices.slice(0, 3));
  const selectNext6 = () => replaceCurrentYearSelections(unpaidMonthIndices.slice(0, 6));
  const selectAllUnpaid = () => replaceCurrentYearSelections(unpaidMonthIndices);
  const clearSelection = () => setSelectedMonthsToPay([]);

  const handleAddStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentName.trim() || !currentResident) return;
    addStudent(
      currentResident.id,
      {
        name: newStudentName.trim(),
        class: newStudentClass,
        joinedYear: Number(newStudentStartYear) || selectedYear,
        joinedMonthIdx: Number(newStudentStartMonth) || 0,
        stoppedYear: null,
        stoppedMonthIdx: null,
      },
      selectedYear
    );
    setNewStudentName('');
    setIsAddingStudent(false);
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentResident || selectedMonthsToPay.length === 0) return;

    const collector = collectors.find((c) => c.id === selectedCollectorId);
    const collectorName = collector ? collector.name : 'Usthad Collection';
    const expectedSheetNo = collector ? collector.currentReceiptNo : 1;
    const enteredSheetNum = parseInt(receiptSheet, 10);

    if (!isNaN(enteredSheetNum) && enteredSheetNum !== expectedSheetNo) {
      const confirmProceed = window.confirm(
        `⚠️ Receipt Sheet Sequence Notice:\n\nExpected sequential sheet is #${expectedSheetNo}, but you entered #${enteredSheetNum}.\n\nDo you want to proceed with sheet #${enteredSheetNum}?`
      );
      if (!confirmProceed) return;
    }

    try {
      const cleanBook = receiptBook.trim() || (collector?.receiptBook || 'Book #1');
      if (
        isAdmin &&
        collector &&
        cleanBook !== collector.receiptBook &&
        cleanBook !== 'Hard Copy'
      ) {
        updateCollector(collector.id, { receiptBook: cleanBook });
      }

      const res = recordPayment({
        residentId: currentResident.id,
        year: scheduleYear,
        monthIndices: selectedMonthsToPay.map((i) => i.monthIdx),
        yearMonths: selectedMonthsToPay,
        collectorName,
        receiptBook: cleanBook,
        receiptSheet,
        date: paymentDate,
        paymentMode,
        refNo: paymentNote.trim() || undefined,
      });

      const modeNote = paymentNote.trim()
        ? ` (${paymentMode} · Ref: ${paymentNote.trim()})`
        : ` (${paymentMode})`;

      setSuccessMsg(
        `Payment Success! Recorded ₹${res.totalAmount} for ${res.monthsSpan}. Receipt #${res.receiptSheet}${modeNote}`
      );
      setTimeout(() => setSuccessMsg(null), 6000);

      const currentYearSerial = getMemberSerialForYear(currentResident, selectedYear);

      onShowReceipt({
        receiptNo: res.receiptSheet,
        receiptBook: cleanBook,
        collector: collectorName,
        residentName: currentResident.name,
        folio: `${selectedYear}/#${currentYearSerial} (${currentResident.permanentId})`,
        monthsSpan: res.monthsSpan,
        amount: res.totalAmount,
        date: paymentDate,
        paymentMode: res.paymentMode,
        refNo: res.refNo,
        justRecorded: true,
        residentId: currentResident.id,
        residentPhone: currentResident.phone,
        permanentId: currentResident.permanentId,
      });

      setSelectedMonthsToPay([]);
      setPaymentNote('');
      const nextNum = parseInt(receiptSheet, 10);
      if (!isNaN(nextNum)) {
        setReceiptSheet(String(nextNum + 1));
      }
    } catch (err: any) {
      alert(`Payment failed: ${err.message}`);
    }
  };

  if (!currentResident) {
    return null;
  }

  const currentYearSerial = getMemberSerialForYear(currentResident, selectedYear);
  const deskRule = getFeeRuleForYear(selectedYear, feeRules);
  const scheduleRule = getFeeRuleForYear(scheduleYear, feeRules);
  const yearStudents = getStudentsForYear(currentResident, selectedYear);

  return (
    <div className={`space-y-4 sm:space-y-5 ${selectedMonthsToPay.length > 0 ? 'pb-20 lg:pb-0' : ''}`}>
      {/* Member Detail Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setSelectedResidentId(null);
              setSelectedMonthsToPay([]);
            }}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 cursor-pointer transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Master Ledger</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevResident}
              disabled={currentIndexInList <= 0}
              aria-label="Previous member"
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer flex items-center justify-center"
              title="Previous Member"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold tabular-nums">
              {selectedYear}/#{currentYearSerial} · {currentResident.permanentId}
            </span>
            <button
              type="button"
              onClick={handleNextResident}
              disabled={currentIndexInList < 0 || currentIndexInList >= sortedByYearSerial.length - 1}
              aria-label="Next member"
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer flex items-center justify-center"
              title="Next Member"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold tabular-nums">
            <span>
              {selectedYear} Due: {formatCurrency(yearlySummaryForSelectedYear?.totalDue || 0)}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold tabular-nums">
            <span>
              {selectedYear} Paid: {formatCurrency(yearlySummaryForSelectedYear?.totalPaid || 0)}
            </span>
          </span>
          {Number(currentResident.openingArrears || 0) > 0 && (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold tabular-nums"
              title="Historical Dues Until 2025 (Old Physical Ledger)"
            >
              <span>Until-2025: {formatCurrency(Number(currentResident.openingArrears))}</span>
            </span>
          )}
          {onOpenDuesLookup && (
            <button
              type="button"
              onClick={() => onOpenDuesLookup(currentResident.id)}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer transition"
            >
              <Calculator className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Get Dues</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => onOpenEditResident(currentResident.id)}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-semibold cursor-pointer transition"
            >
              <Edit2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Edit Member</span>
            </button>
          )}
        </div>
      </div>

      {/* Success Toast Banner */}
      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss payment confirmation"
            onClick={() => setSuccessMsg(null)}
            className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Clean 2-Column Member Detail Layout (~65% Left / ~35% Right Sticky) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (~65%: Member Profile Card + 3x4 Monthly Fee Schedule) */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Compact Member Profile & Enrolled Students Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-extrabold text-sm flex items-center justify-center shrink-0 tabular-nums">
                  #{currentYearSerial}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-xl font-extrabold text-slate-900 font-malayalam leading-relaxed">
                      {currentResident.name}
                    </h2>
                    <span className="text-xs font-mono font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200 tabular-nums">
                      {currentResident.permanentId}
                    </span>
                  </div>
                  {currentResident.englishName && (
                    <div className="text-xs text-slate-600 font-medium mt-0.5">
                      {currentResident.englishName}
                    </div>
                  )}
                  <div className="mt-2 flex items-center gap-3 flex-wrap text-xs text-slate-600">
                    {currentResident.houseName && (
                      <span className="inline-flex items-center gap-1">
                        <Home className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span>{currentResident.houseName}</span>
                      </span>
                    )}
                    {currentResident.phone && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span>{currentResident.phone}</span>
                      </span>
                    )}
                  </div>
                  {(Number(currentResident.openingArrears || 0) > 0 ||
                    currentResident.oldLedgerName ||
                    currentResident.oldLedgerPageNo ||
                    currentResident.oldLedgerOrderNo) && (
                    <div className="mt-2 inline-flex items-center gap-2 flex-wrap px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-950">
                      <BookOpen className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                      <span>
                        Until-2025 Ledger:{' '}
                        <strong className="tabular-nums">
                          {formatCurrency(Number(currentResident.openingArrears || 0))}
                        </strong>
                      </span>
                      {currentResident.oldLedgerName && (
                        <span>· Name: <strong className="font-malayalam">{currentResident.oldLedgerName}</strong></span>
                      )}
                      {currentResident.oldLedgerPageNo && (
                        <span className="tabular-nums">· Page: <strong>{currentResident.oldLedgerPageNo}</strong></span>
                      )}
                      {currentResident.oldLedgerOrderNo && (
                        <span className="tabular-nums">· Order: <strong>{currentResident.oldLedgerOrderNo}</strong></span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Monthly Rate Summary Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 sm:text-right shrink-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  {MONTH_NAMES[selectedMonthIdx]} {selectedYear} Rate
                </div>
                <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {formatCurrency(activeMonthCalculation?.fee || 0)}
                  <span className="text-xs font-medium text-slate-600"> / mo</span>
                </div>
                <div className="mt-1 flex sm:justify-end items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      activeMonthCalculation?.isExemptNoFee
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {activeMonthCalculation?.isExemptNoFee
                      ? 'Exempt (No Mahallu Fee)'
                      : activeMonthCalculation?.isMahalluRate
                      ? `Mahallu ₹${deskRule.mahalluFee}`
                      : `${activeMonthCalculation?.activeCount} Studying · ₹${deskRule.studentFee}/std`}
                  </span>
                </div>
              </div>
            </div>

            {/* Succession & Mahallu Exemption Row */}
            {(currentResident.successions?.length || isAdmin) && (
              <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2 flex-wrap">
                  {currentResident.successions?.map((succ, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 text-slate-700 rounded-lg px-2.5 py-1 text-[11px] font-medium"
                    >
                      <History className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                      <span>
                        Succession ({succ.year}): {succ.relation} · Prev: {succ.predecessorName}
                      </span>
                    </span>
                  ))}
                </div>
                {isAdmin && (
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(currentResident.exemptMahalluFee)}
                      onChange={(e) =>
                        updateResident(currentResident.id, {
                          exemptMahalluFee: e.target.checked,
                        })
                      }
                      className="rounded text-emerald-700 focus:ring-emerald-600"
                    />
                    <span>Exempt Mahallu Fee (₹0 when 0 students)</span>
                  </label>
                )}
              </div>
            )}

            {/* Enrolled Students Horizontal Chips & Inline Manager */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>
                    Enrolled Students ({selectedYear}: {yearStudents.length})
                  </span>
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsAddingStudent(!isAddingStudent)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isAddingStudent ? 'Cancel' : 'Add Child'}</span>
                  </button>
                )}
              </div>

              {isAddingStudent && isAdmin && (
                <form
                  onSubmit={handleAddStudentSubmit}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2.5 animate-fadeIn"
                >
                  <div className="font-bold text-slate-900">Enroll New Student</div>
                  <input
                    type="text"
                    required
                    placeholder="Child Full Name (Malayalam / English)..."
                    value={newStudentName}
                    onChange={(e) => setNewStudentName(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 text-xs"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Class
                      </label>
                      <select
                        aria-label="Student Class"
                        value={newStudentClass}
                        onChange={(e) => setNewStudentClass(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs focus:outline-none"
                      >
                        {CLASSES_LIST.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Start Month
                      </label>
                      <select
                        aria-label="Student Start Month"
                        value={newStudentStartMonth}
                        onChange={(e) => setNewStudentStartMonth(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs focus:outline-none"
                      >
                        {MONTH_NAMES.map((m, idx) => (
                          <option key={m} value={idx}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 block mb-1">
                        Start Year
                      </label>
                      <input
                        type="number"
                        aria-label="Student Start Year"
                        min="2015"
                        max="2035"
                        value={newStudentStartYear}
                        onChange={(e) => setNewStudentStartYear(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-xs cursor-pointer transition"
                    >
                      Save Student
                    </button>
                  </div>
                </form>
              )}

              {yearStudents.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {yearStudents.map((student) => {
                    const isStopped =
                      student.stoppedYear !== null && student.stoppedMonthIdx !== null;
                    const isEditingStop = stoppingStudentId === student.id;
                    const isRestarting = restartingStudentId === student.id;
                    const isConfirmingDelete = confirmDeleteStudentId === student.id;
                    const hasEarlierYears = studentExistsInEarlierYear(
                      currentResident,
                      student.id,
                      selectedYear,
                      years
                    );
                    const isEditingFull = editingStudentId === student.id;
                    const hasRejoinHistory = Boolean(
                      student.periods && student.periods.length > 1
                    );

                    return (
                      <div
                        key={student.id}
                        className={`p-3 rounded-xl border text-xs flex flex-col gap-2 ${
                          isStopped
                            ? 'bg-slate-50 border-slate-200'
                            : 'bg-emerald-50/40 border-emerald-200'
                        }`}
                      >
                        {isEditingFull && isAdmin ? (
                          <StudentInlineEditor
                            student={student}
                            onSave={(updates) => {
                              updateStudent(
                                currentResident.id,
                                student.id,
                                updates,
                                selectedYear
                              );
                              setEditingStudentId(null);
                            }}
                            onCancel={() => setEditingStudentId(null)}
                          />
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {student.photoUrl && (
                                  <button
                                    type="button"
                                    aria-label={`View photo for ${student.name}`}
                                    onClick={() =>
                                      setPreviewStudentPhoto({
                                        name: student.name,
                                        className: student.class,
                                        photoUrl: student.photoUrl!,
                                      })
                                    }
                                    className="w-11 h-11 rounded-xl overflow-hidden border border-emerald-200 bg-white shrink-0 cursor-pointer hover:ring-2 hover:ring-emerald-600 transition"
                                    title="Tap to view photo"
                                  >
                                    <img
                                      src={student.photoUrl}
                                      alt={student.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-slate-900 font-malayalam leading-relaxed">
                                      {student.name}
                                    </span>
                                    <span className="bg-white text-emerald-800 border border-emerald-200 px-1.5 py-0.2 rounded-md text-[10px] font-bold">
                                      {student.class}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-600 mt-0.5">
                                    {isStopped ? (
                                      <span>
                                        Stopped {MONTH_SHORT_NAMES[student.stoppedMonthIdx ?? 0]}{' '}
                                        {student.stoppedYear} · Started{' '}
                                        {MONTH_SHORT_NAMES[student.joinedMonthIdx ?? 0]}{' '}
                                        {student.joinedYear}
                                      </span>
                                    ) : (
                                      <span className="text-emerald-800 font-medium">
                                        {hasRejoinHistory
                                          ? formatStudentTimelineLabel(student)
                                          : `Started ${MONTH_SHORT_NAMES[student.joinedMonthIdx ?? 0]} ${student.joinedYear}`}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {isAdmin && (
                                <div className="flex items-center gap-1 flex-wrap justify-end shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingStudentId(student.id);
                                      setStoppingStudentId(null);
                                      setRestartingStudentId(null);
                                    }}
                                    className="px-2 py-1 rounded-md bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  {isStopped ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRestartingStudentId(
                                          isRestarting ? null : student.id
                                        );
                                        setStoppingStudentId(null);
                                      }}
                                      className="px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer bg-emerald-700 hover:bg-emerald-800 text-white"
                                    >
                                      {isRestarting ? 'Cancel' : 'Restart'}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setStoppingStudentId(isEditingStop ? null : student.id);
                                        setRestartingStudentId(null);
                                      }}
                                      className="px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200"
                                    >
                                      {isEditingStop ? 'Cancel' : 'Stop'}
                                    </button>
                                  )}
                                  {isStopped && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setStopMonth(
                                          student.stoppedMonthIdx ?? selectedMonthIdx
                                        );
                                        setStopYear(student.stoppedYear ?? selectedYear);
                                        setStoppingStudentId(isEditingStop ? null : student.id);
                                        setRestartingStudentId(null);
                                      }}
                                      className="px-1.5 py-1 text-[10px] text-slate-700 border border-slate-300 rounded-md bg-white cursor-pointer"
                                    >
                                      Edit Stop
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    aria-label={`Remove student ${student.name}`}
                                    onClick={() => {
                                      if (hasEarlierYears) {
                                        setConfirmDeleteStudentId(
                                          isConfirmingDelete ? null : student.id
                                        );
                                        setStoppingStudentId(null);
                                        setRestartingStudentId(null);
                                      } else {
                                        deleteStudent(
                                          currentResident.id,
                                          student.id,
                                          selectedYear,
                                          false
                                        );
                                      }
                                    }}
                                    className="p-1 text-slate-500 hover:text-rose-700 cursor-pointer"
                                    title="Remove Student"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {isConfirmingDelete && isAdmin && (
                              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg space-y-1.5 text-[11px]">
                                <span className="font-bold text-rose-900 block">
                                  Keep earlier years (before {selectedYear}) or delete everywhere?
                                </span>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteStudent(
                                        currentResident.id,
                                        student.id,
                                        selectedYear,
                                        false
                                      );
                                      setConfirmDeleteStudentId(null);
                                    }}
                                    className="px-2 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded font-bold text-[10px] cursor-pointer"
                                  >
                                    Remove {selectedYear}+ Only
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteStudent(
                                        currentResident.id,
                                        student.id,
                                        selectedYear,
                                        true
                                      );
                                      setConfirmDeleteStudentId(null);
                                    }}
                                    className="px-2 py-1 bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 rounded font-semibold text-[10px] cursor-pointer"
                                  >
                                    Delete Everywhere
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStudentId(null)}
                                    className="px-2 py-1 text-slate-700 text-[10px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}

                            {isEditingStop && isAdmin && (
                              <div className="p-2.5 bg-white border border-slate-200 rounded-lg text-xs space-y-2">
                                <span className="font-bold text-slate-900 block text-[11px]">
                                  Select Stop Month &amp; Year:
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <select
                                    aria-label="Stop Month"
                                    value={stopMonth}
                                    onChange={(e) => setStopMonth(Number(e.target.value))}
                                    className="bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs"
                                  >
                                    {MONTH_NAMES.map((m, idx) => (
                                      <option key={m} value={idx}>
                                        {m}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    aria-label="Stop Year"
                                    min="2015"
                                    max="2035"
                                    value={stopYear}
                                    onChange={(e) => setStopYear(Number(e.target.value))}
                                    className="bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs font-mono font-bold tabular-nums"
                                  />
                                </div>
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const periods = (student.periods && student.periods.length > 0
                                        ? student.periods
                                        : [
                                            {
                                              joinedYear: student.joinedYear,
                                              joinedMonthIdx: student.joinedMonthIdx,
                                              stoppedYear: null,
                                              stoppedMonthIdx: null,
                                            },
                                          ]
                                      ).map((p, idx, arr) =>
                                        idx === arr.length - 1
                                          ? {
                                              ...p,
                                              stoppedYear: Number(stopYear),
                                              stoppedMonthIdx: Number(stopMonth),
                                            }
                                          : { ...p }
                                      );
                                      updateStudent(
                                        currentResident.id,
                                        student.id,
                                        {
                                          stoppedYear: Number(stopYear),
                                          stoppedMonthIdx: Number(stopMonth),
                                          periods,
                                        },
                                        selectedYear
                                      );
                                      setStoppingStudentId(null);
                                    }}
                                    className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-md text-xs cursor-pointer"
                                  >
                                    Save Stop Date
                                  </button>
                                </div>
                              </div>
                            )}

                            {isRestarting && isAdmin && (
                              <div className="p-2.5 bg-white border border-emerald-200 rounded-lg text-xs space-y-2">
                                <span className="font-bold text-emerald-900 block text-[11px]">
                                  Restart / Rejoin Month &amp; Year:
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <select
                                    aria-label="Restart Month"
                                    value={restartMonth}
                                    onChange={(e) => setRestartMonth(Number(e.target.value))}
                                    className="bg-slate-50 border border-emerald-300 rounded px-2 py-1 text-xs"
                                  >
                                    {MONTH_NAMES.map((m, idx) => (
                                      <option key={m} value={idx}>
                                        {m}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    aria-label="Restart Year"
                                    min="2015"
                                    max="2035"
                                    value={restartYear}
                                    onChange={(e) => setRestartYear(Number(e.target.value))}
                                    className="bg-slate-50 border border-emerald-300 rounded px-2 py-1 text-xs font-mono font-bold tabular-nums"
                                  />
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      toggleStudentStatus(
                                        currentResident.id,
                                        student.id,
                                        null,
                                        null,
                                        selectedYear
                                      );
                                      setRestartingStudentId(null);
                                    }}
                                    className="text-[11px] text-emerald-700 hover:underline font-semibold cursor-pointer"
                                  >
                                    Undo stop
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      restartStudent(
                                        currentResident.id,
                                        student.id,
                                        Number(restartYear),
                                        Number(restartMonth),
                                        selectedYear
                                      );
                                      setRestartingStudentId(null);
                                    }}
                                    className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-md text-xs cursor-pointer"
                                  >
                                    Save Restart
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3 text-center text-xs text-slate-600">
                  No enrolled students for {selectedYear}. Standard Mahallu tier applies.
                </div>
              )}
            </div>
          </div>

          {/* 2. Monthly Fee Schedule: 3x4 Clickable Month Tiles */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span>Monthly Fee Schedule ({scheduleYear})</span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  Rate: ₹{scheduleRule.studentFee}/std ·{' '}
                  {currentResident.exemptMahalluFee
                    ? 'Exempt ₹0'
                    : `Mahallu ₹${scheduleRule.mahalluFee}`}{' '}
                  · Paid {formatCurrency(yearlySummaryForSchedule?.totalPaid || 0)} · Due{' '}
                  {formatCurrency(yearlySummaryForSchedule?.totalDue || 0)}
                </p>
              </div>

              {/* Multi-Year Schedule Switcher Pills */}
              <div className="flex items-center gap-1 flex-wrap">
                {payYears.map((y) => {
                  const selCount = selectedMonthsToPay.filter((i) => i.year === y).length;
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setScheduleYear(y)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer tabular-nums ${
                        scheduleYear === y
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : selCount > 0
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {y}
                      {selCount > 0 ? ` (${selCount})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Select Presets */}
            <div className="flex items-center justify-between gap-2 flex-wrap bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-slate-600 mr-1">Quick Select:</span>
                <button
                  type="button"
                  onClick={selectUpToCurrent}
                  className="min-h-[38px] sm:min-h-0 px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-800 border border-slate-200 hover:border-emerald-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  Up to Current
                </button>
                <button
                  type="button"
                  onClick={selectNext3}
                  className="min-h-[38px] sm:min-h-0 px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-800 border border-slate-200 hover:border-emerald-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  Next 3
                </button>
                <button
                  type="button"
                  onClick={selectNext6}
                  className="min-h-[38px] sm:min-h-0 px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-800 border border-slate-200 hover:border-emerald-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  Next 6
                </button>
                <button
                  type="button"
                  onClick={selectAllUnpaid}
                  className="min-h-[38px] sm:min-h-0 px-2.5 py-1 bg-white hover:bg-emerald-50 text-emerald-800 border border-slate-200 hover:border-emerald-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  All Unpaid ({unpaidMonthIndices.length})
                </button>
              </div>
              {selectedMonthsToPay.length > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="min-h-[38px] sm:min-h-0 px-2.5 py-1 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  Clear ({selectedMonthsToPay.length})
                </button>
              )}
            </div>

            {/* 3x4 Grid on Mobile / 4x3 Grid on Tablet & Desktop */}
            <div className="grid grid-cols-3 md:grid-cols-4 gap-2 sm:gap-3">
              {MONTH_SHORT_NAMES.map((mShort, idx) => {
                const mName = MONTH_NAMES[idx];
                const mStatus = yearlySummaryForSchedule?.months[idx];
                const { fee, activeCount, isExemptNoFee } = calculateMonthlyFee(
                  currentResident,
                  scheduleYear,
                  idx,
                  feeRules
                );
                const isPaid = Boolean(mStatus?.paid);
                const isChecked = selectedMonthsToPay.some(
                  (i) => i.year === scheduleYear && i.monthIdx === idx
                );

                if (isPaid && mStatus) {
                  return (
                    <div
                      key={mName}
                      className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-slate-900">{mShort}</span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 bg-white border border-emerald-200 px-1.5 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>Paid</span>
                        </span>
                      </div>

                      <div>
                        <div className="text-base font-extrabold text-emerald-800 tabular-nums">
                          {formatCurrency(mStatus.paidAmount)}
                        </div>
                        <div className="text-[10px] text-slate-600 truncate tabular-nums mt-0.5">
                          #{mStatus.paymentDetails?.receiptSheet || '—'}
                          {mStatus.paymentDetails?.date ? ` · ${mStatus.paymentDetails.date}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-1 border-t border-emerald-200/70">
                        <button
                          type="button"
                          onClick={() => {
                            const resolved = resolveFullReceiptForMonthPayment({
                              resident: currentResident,
                              paymentDetails: mStatus.paymentDetails,
                              reconciledEntries,
                              fallbackMonthSpan: `${mName} ${scheduleYear}`,
                              fallbackAmount: mStatus.paidAmount,
                            });
                            onShowReceipt({
                              receiptNo: resolved.receiptNo,
                              receiptBook: resolved.receiptBook,
                              collector: resolved.collector,
                              residentName: currentResident.name,
                              folio: `${scheduleYear}/#${getMemberSerialForYear(currentResident, scheduleYear)} (${currentResident.permanentId})`,
                              monthsSpan: resolved.monthsSpan,
                              amount: resolved.amount,
                              date: resolved.date,
                              paymentMode: resolved.paymentMode,
                              refNo: resolved.refNo,
                              residentId: currentResident.id,
                              residentPhone: currentResident.phone,
                              permanentId: currentResident.permanentId,
                            });
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 hover:underline cursor-pointer"
                        >
                          <Receipt className="w-3 h-3" aria-hidden="true" />
                          <span>Receipt</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            aria-label={`Reverse payment for ${mName} ${scheduleYear}`}
                            onClick={() =>
                              deletePayment(
                                currentResident.id,
                                mStatus.monthKey,
                                mStatus.paymentDetails?.paymentGroupId
                              )
                            }
                            className="p-1 text-slate-500 hover:text-rose-700 rounded cursor-pointer"
                            title="Reverse Payment"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                if (isExemptNoFee) {
                  return (
                    <div
                      key={mName}
                      className="rounded-xl bg-slate-100 border border-slate-200 p-3 flex flex-col justify-between gap-2 text-slate-600"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-slate-700">{mShort}</span>
                        <span className="text-[10px] font-semibold bg-white border border-slate-200 px-1.5 py-0.5 rounded-full">
                          Exempt
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-600 tabular-nums">— ₹0</div>
                      <div className="text-[10px] text-slate-600">No fee due</div>
                    </div>
                  );
                }

                return (
                  <button
                    key={mName}
                    type="button"
                    aria-pressed={isChecked}
                    onClick={() => toggleMonthSelection(idx)}
                    className={`rounded-xl p-3 border text-left flex flex-col justify-between gap-2 transition cursor-pointer ${
                      isChecked
                        ? 'bg-emerald-700 text-white border-emerald-700 ring-2 ring-emerald-200 shadow-xs'
                        : 'bg-rose-50/75 hover:bg-rose-50 text-rose-900 border-rose-200 hover:border-rose-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="font-bold text-xs">{mShort}</span>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center text-[10px] font-bold border ${
                          isChecked
                            ? 'bg-white text-emerald-700 border-white'
                            : 'bg-white text-rose-700 border-rose-300'
                        }`}
                      >
                        {isChecked ? '✓' : ''}
                      </span>
                    </div>

                    <div>
                      <div className="text-base font-extrabold tabular-nums">
                        {formatCurrency(fee)}
                      </div>
                      <div
                        className={`text-[10px] font-medium mt-0.5 ${
                          isChecked ? 'text-emerald-100' : 'text-rose-700'
                        }`}
                      >
                        {isChecked
                          ? 'Selected to pay'
                          : activeCount > 0
                          ? `Due · ${activeCount} Std`
                          : 'Due · Mahallu'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (~35%: Sticky Payment & Receipt Desk) */}
        <aside ref={paymentDeskRef} className="lg:col-span-4 lg:sticky lg:top-20 scroll-mt-24">
          <form
            onSubmit={handlePaymentSubmit}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                <span>Payment &amp; Receipt Desk</span>
              </h3>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full tabular-nums">
                {selectedMonthsToPay.length} mo(s)
              </span>
            </div>

            {/* Live Subtotal Summary Card */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Selected Period</span>
                <span className="font-semibold text-slate-900 text-right">
                  {selectedMonthsToPay.length > 0
                    ? formatCrossYearMonthsSpan(selectedMonthsToPay)
                    : 'None selected'}
                </span>
              </div>
              <div className="flex items-baseline justify-between pt-2 border-t border-slate-200/80">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Total Amount
                </span>
                <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(multiMonthTotal)}
                </span>
              </div>
            </div>

            {/* Collector Usthad */}
            <div className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="font-bold text-slate-700 block">Collector Usthad</label>
                  {(() => {
                    const activeCol = collectors.find((c) => c.id === selectedCollectorId) || defaultCol;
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
                    value={selectedCollectorId}
                    onChange={(e) => handleCollectorChange(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {collectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.receiptBook})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 truncate">
                      <User className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
                      <span className="truncate">{defaultCol?.name || currentUser.name}</span>
                    </span>
                    <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-md tabular-nums">
                      {defaultCol?.receiptBook || currentUser.assignedBook}
                    </span>
                  </div>
                )}
              </div>

              {/* Cash vs UPI Segmented Toggle */}
              <div>
                <span className="text-xs font-bold text-slate-700 block mb-1.5">
                  Payment Mode
                </span>
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setPaymentMode('Cash')}
                    className={`min-h-[44px] sm:min-h-0 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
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
                    className={`min-h-[44px] sm:min-h-0 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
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
                <UpiQrCard
                  collector={collectors.find((c) => c.id === selectedCollectorId) || defaultCol}
                  amount={multiMonthTotal}
                  note={
                    selectedMonthsToPay.length > 0
                      ? `Sl ${currentYearSerial} ${formatCrossYearMonthsSpan(selectedMonthsToPay)}`
                      : undefined
                  }
                  compact
                  onOpenSetupProfile={!isAdmin ? onOpenProfile : undefined}
                />
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Receipt Book</label>
                  <input
                    type="text"
                    required
                    readOnly={!isAdmin}
                    value={receiptBook}
                    onChange={(e) => setReceiptBook(e.target.value)}
                    className={`w-full border rounded-lg px-2.5 py-2 text-xs font-semibold tabular-nums ${
                      !isAdmin
                        ? 'bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed'
                        : 'bg-slate-50 border-slate-300 text-slate-900'
                    }`}
                    placeholder="Book #1"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Sheet No (Auto)</label>
                  <input
                    type="text"
                    required
                    value={receiptSheet}
                    onChange={(e) => setReceiptSheet(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    placeholder="143"
                  />
                </div>
              </div>

              {(() => {
                const activeCol = collectors.find((c) => c.id === selectedCollectorId);
                const expectedSheetNo = activeCol ? activeCol.currentReceiptNo : 1;
                const enteredSheetNum = parseInt(receiptSheet, 10);
                const hasMismatch = !isNaN(enteredSheetNum) && enteredSheetNum !== expectedSheetNo;

                if (hasMismatch) {
                  return (
                    <div className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200 tabular-nums">
                      {enteredSheetNum > expectedSheetNo
                        ? `Notice: Expected sequential #${expectedSheetNo} (${enteredSheetNum - expectedSheetNo} skipped)`
                        : `Notice: Lower than expected sheet #${expectedSheetNo}`}
                    </div>
                  );
                }
                if (!isNaN(enteredSheetNum)) {
                  return (
                    <div className="text-[11px] text-emerald-700 font-semibold tabular-nums">
                      ✓ Next sequential sheet #{expectedSheetNo}
                    </div>
                  );
                }
                return null;
              })()}

              <div>
                <label className="font-bold text-slate-700 block mb-1">Payment Date</label>
                <input
                  type="date"
                  aria-label="Payment Date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-900 tabular-nums"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  {paymentMode === 'UPI' ? 'Ref / Reg No (UPI / UTR)' : 'Ref No / Note (Optional)'}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  aria-label="Payment reference number or note"
                  placeholder={
                    paymentMode === 'UPI'
                      ? 'Last 4–6 digits or full Ref/Reg No (e.g. 4829)'
                      : 'Optional receipt note or ref...'
                  }
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 placeholder:text-slate-500"
                />
                {paymentMode === 'UPI' && (
                  <p className="mt-1 text-[10px] text-slate-600 leading-snug">
                    Already paid via GPay earlier? Enter the last 4–6 digits or full Ref/Reg No to print on receipt.
                  </p>
                )}
                {paymentMode === 'UPI' &&
                  (() => {
                    const dup = findDuplicateRefEntry(reconciledEntries, paymentNote);
                    if (!dup) return null;
                    return (
                      <div className="mt-1.5 text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        ⚠️ Ref &quot;{paymentNote.trim()}&quot; already exists on Receipt #{dup.receiptNo} (Sl #{dup.slNo} · {dup.date}).
                      </div>
                    );
                  })()}
              </div>
            </div>

            <button
              type="submit"
              disabled={selectedMonthsToPay.length === 0}
              className={`w-full min-h-[48px] py-3 px-4 rounded-xl font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition cursor-pointer ${
                selectedMonthsToPay.length > 0
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs'
                  : 'bg-slate-200 text-slate-600 cursor-not-allowed'
              }`}
            >
              <Receipt className="w-4 h-4" aria-hidden="true" />
              <span className="tabular-nums">
                Record Payment &amp; Print Receipt ({formatCurrency(multiMonthTotal)})
              </span>
            </button>
          </form>
        </aside>
      </div>

      {/* MOBILE STICKY BOTTOM CHECKOUT BAR (< lg, appears when 1+ months are selected) */}
      {selectedMonthsToPay.length > 0 && (
        <div className="lg:hidden fixed bottom-[calc(57px+env(safe-area-inset-bottom))] inset-x-0 z-30 bg-white/95 backdrop-blur-xs border-t border-emerald-200 px-4 py-2.5 shadow-[0_-6px_18px_rgba(6,59,39,0.12)] flex items-center justify-between gap-3 animate-fadeIn">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wide tabular-nums">
              {selectedMonthsToPay.length} Month{selectedMonthsToPay.length > 1 ? 's' : ''} Selected
            </div>
            <div className="text-base font-extrabold text-slate-900 tabular-nums leading-tight">
              {formatCurrency(multiMonthTotal)}
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              paymentDeskRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-sm inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
          >
            <CreditCard className="w-4 h-4" aria-hidden="true" />
            <span>Proceed to Pay</span>
          </button>
        </div>
      )}

      {/* Student Photo Lightbox (Enrolled Students section only) */}
      {previewStudentPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewStudentPhoto(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xs w-full overflow-hidden animate-fadeIn"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-emerald-950 text-white px-4 py-3 flex items-center justify-between">
              <div className="min-w-0">
                <div className="font-bold text-sm font-malayalam truncate">
                  {previewStudentPhoto.name}
                </div>
                <div className="text-[11px] text-emerald-300 font-semibold">
                  {previewStudentPhoto.className}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close student photo preview"
                onClick={() => setPreviewStudentPhoto(null)}
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-emerald-900 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex justify-center">
              <img
                src={previewStudentPhoto.photoUrl}
                alt={previewStudentPhoto.name}
                className="w-56 h-56 rounded-2xl object-cover border border-emerald-200 shadow-sm bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
