import React, { useState, useMemo, useEffect } from 'react';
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
  calculateAllYearsBalance,
  formatCurrency,
  formatCrossYearMonthsSpan,
  formatStudentTimelineLabel,
  getEnrolledStudentsForYear,
  getFeeRuleForYear,
  getSelectablePayYears,
  getStudentsForYear,
  normalizeSortedYearMonths,
  searchStudentsForYear,
  studentExistsInEarlierYear,
} from '../utils/feeCalculator';
import { ReceiptData } from './modals/ReceiptModal';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Plus,
  Trash2,
  Calendar,
  CreditCard,
  CheckCircle,
  Receipt,
  History,
  Phone,
  Home,
  Tag,
  AlertCircle,
  User,
  Edit2,
  X,
} from 'lucide-react';
import { StudentInlineEditor } from './StudentInlineEditor';
import { StudentSearchDropdown } from './StudentSearchDropdown';

interface CollectionDeskProps {
  onShowReceipt: (receiptData: ReceiptData) => void;
  onOpenEditResident: (residentId: string) => void;
}

export const CollectionDesk: React.FC<CollectionDeskProps> = ({
  onShowReceipt,
  onOpenEditResident,
}) => {
  const {
    residents,
    collectors,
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

  // Search input state
  const [searchQuery, setSearchQuery] = useState('');
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [historyYear, setHistoryYear] = useState<number>(selectedYear);

  // Col 1: Add new student inline form state (default January = full year)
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
    setHistoryYear(selectedYear);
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
  }, [selectedResidentId]);

  // Col 3: Multi-month collection form state (supports cross-year receipts)
  const payYears = useMemo(() => getSelectablePayYears(years), [years]);
  const [deskPayYear, setDeskPayYear] = useState<number>(selectedYear);
  const [selectedMonthsToPay, setSelectedMonthsToPay] = useState<YearMonthItem[]>([]);

  useEffect(() => {
    setDeskPayYear(selectedYear);
  }, [selectedYear]);

  // Default collector to current logged-in Usthad or first collector
  const defaultCol = useMemo(() => {
    if (currentUser.role === 'usthad' && currentUser.collectorId) {
      return collectors.find((c) => c.id === currentUser.collectorId) || collectors[0];
    }
    return collectors[0];
  }, [currentUser, collectors]);

  const [selectedCollectorId, setSelectedCollectorId] = useState<string>(
    defaultCol?.id || ''
  );
  const [receiptBook, setReceiptBook] = useState<string>(defaultCol?.receiptBook || 'Book #1');
  const [receiptSheet, setReceiptSheet] = useState<string>(
    defaultCol?.currentReceiptNo ? String(defaultCol.currentReceiptNo) : '101'
  );
  const [paymentDate, setPaymentDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Sync collector on user switch or when collectors list updates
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

  // Filter residents for search (including active year's serial number)
  const filteredResidents = useMemo(() => {
    if (!searchQuery.trim()) return residents;
    const q = searchQuery.toLowerCase().trim();
    const matches = residents.filter((r) => {
      const yearSerial = getMemberSerialForYear(r, selectedYear).toString();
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
        getMemberSerialForYear(a, selectedYear).toString() === q ||
        a.serialNumber.toString() === q;
      const bExact =
        getMemberSerialForYear(b, selectedYear).toString() === q ||
        b.serialNumber.toString() === q;
      if (aExact && !bExact) return -1;
      if (!aExact && bExact) return 1;
      return getMemberSerialForYear(a, selectedYear) - getMemberSerialForYear(b, selectedYear);
    });
  }, [residents, searchQuery, selectedYear]);

  const studentSearchMatches = useMemo(
    () => searchStudentsForYear(residents, studentSearchQuery, selectedYear, getMemberSerialForYear),
    [residents, studentSearchQuery, selectedYear, getMemberSerialForYear]
  );

  const handlePrevResident = () => {
    if (!currentResident) return;
    const currentIndex = residents.findIndex((r) => r.id === currentResident.id);
    if (currentIndex > 0) {
      setSelectedResidentId(residents[currentIndex - 1].id);
      setSelectedMonthsToPay([]);
    }
  };

  const handleNextResident = () => {
    if (!currentResident) return;
    const currentIndex = residents.findIndex((r) => r.id === currentResident.id);
    if (currentIndex < residents.length - 1) {
      setSelectedResidentId(residents[currentIndex + 1].id);
      setSelectedMonthsToPay([]);
    }
  };

  const yearlySummaryForHistory = useMemo(() => {
    if (!currentResident) return null;
    return calculateYearlySummary(currentResident, historyYear, feeRules);
  }, [currentResident, historyYear, feeRules]);

  const allYearsBalance = useMemo(() => {
    if (!currentResident) return null;
    return calculateAllYearsBalance(currentResident, years, feeRules);
  }, [currentResident, years, feeRules]);

  const activeMonthCalculation = useMemo(() => {
    if (!currentResident) return null;
    return calculateMonthlyFee(currentResident, selectedYear, selectedMonthIdx, feeRules);
  }, [currentResident, selectedYear, selectedMonthIdx, feeRules]);

  const unpaidMonthIndices = useMemo(() => {
    if (!currentResident) return [];
    const indices: number[] = [];
    for (let m = 0; m < 12; m++) {
      const monthKey = `${MONTH_NAMES[m]} ${deskPayYear}`;
      if (!currentResident.months[monthKey]?.paid) {
        indices.push(m);
      }
    }
    return indices;
  }, [currentResident, deskPayYear]);

  const multiMonthTotal = useMemo(() => {
    if (!currentResident) return 0;
    return selectedMonthsToPay.reduce((sum, item) => {
      const { fee } = calculateMonthlyFee(currentResident, item.year, item.monthIdx, feeRules);
      return sum + fee;
    }, 0);
  }, [currentResident, selectedMonthsToPay, feeRules]);

  const toggleMonthSelection = (mIdx: number) => {
    const exists = selectedMonthsToPay.some(
      (i) => i.year === deskPayYear && i.monthIdx === mIdx
    );
    if (exists) {
      setSelectedMonthsToPay(
        selectedMonthsToPay.filter((i) => !(i.year === deskPayYear && i.monthIdx === mIdx))
      );
    } else {
      setSelectedMonthsToPay(
        normalizeSortedYearMonths([...selectedMonthsToPay, { year: deskPayYear, monthIdx: mIdx }])
      );
    }
  };

  const replaceCurrentYearSelections = (indices: number[]) => {
    const otherYears = selectedMonthsToPay.filter((i) => i.year !== deskPayYear);
    const next = indices.map((mIdx) => ({ year: deskPayYear, monthIdx: mIdx }));
    setSelectedMonthsToPay(normalizeSortedYearMonths([...otherYears, ...next]));
  };

  const selectUpToCurrent = () => {
    const valid = unpaidMonthIndices.filter((idx) => idx <= selectedMonthIdx);
    replaceCurrentYearSelections(valid);
  };

  const selectNext3 = () => {
    const valid = unpaidMonthIndices.slice(0, 3);
    replaceCurrentYearSelections(valid);
  };

  const selectNext6 = () => {
    const valid = unpaidMonthIndices.slice(0, 6);
    replaceCurrentYearSelections(valid);
  };

  const selectAllUnpaid = () => {
    replaceCurrentYearSelections(unpaidMonthIndices);
  };

  const clearSelection = () => {
    setSelectedMonthsToPay([]);
  };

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
        year: deskPayYear,
        monthIndices: selectedMonthsToPay.map((i) => i.monthIdx),
        yearMonths: selectedMonthsToPay,
        collectorName,
        receiptBook: cleanBook,
        receiptSheet,
        date: paymentDate,
      });

      setSuccessMsg(
        `Recorded ₹${res.totalAmount} for ${res.monthsSpan}. Receipt #${res.receiptSheet}`
      );
      setTimeout(() => setSuccessMsg(null), 6000);

      onShowReceipt({
        receiptNo: res.receiptSheet,
        receiptBook: cleanBook,
        collector: collectorName,
        residentName: currentResident.name,
        folio: `${selectedYear}/#${currentYearSerial} (${currentResident.permanentId})`,
        monthsSpan: res.monthsSpan,
        amount: res.totalAmount,
        date: paymentDate,
        residentId: currentResident.id,
        residentPhone: currentResident.phone,
        permanentId: currentResident.permanentId,
      });

      setSelectedMonthsToPay([]);
      const nextNum = parseInt(receiptSheet, 10);
      if (!isNaN(nextNum)) {
        setReceiptSheet(String(nextNum + 1));
      }
    } catch (err: any) {
      alert(`Payment failed: ${err.message}`);
    }
  };

  if (residents.length === 0) {
    return (
      <div className="bg-white rounded-xl p-8 text-center border border-slate-200 mb-6">
        <p className="text-slate-500">No resident records found. Add a resident to get started.</p>
      </div>
    );
  }

  const currentYearSerial = currentResident
    ? getMemberSerialForYear(currentResident, selectedYear)
    : null;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 mb-8">
      {/* Top Bar of Collection Desk: Member & Student Search + Quick Navigation */}
      <div className="bg-slate-50 border-b border-slate-200 rounded-t-2xl px-4 py-3 sm:px-6 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Dual Search Area: Member Folio Search + Dedicated Student Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          {/* Folio / Member Search Box */}
          <div className="relative w-full sm:w-64 lg:w-72">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
              <Search className="w-4 h-4" aria-hidden="true" />
            </div>
            <input
              type="text"
              aria-label="Search member by Serial Number, Permanent ID, or Name"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim() && filteredResidents.length > 0) {
                  e.preventDefault();
                  setSelectedResidentId(filteredResidents[0].id);
                  setSearchQuery('');
                  setSelectedMonthsToPay([]);
                }
              }}
              placeholder="Search Serial #, Permanent ID, Name..."
              className="w-full pl-9 pr-8 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 shadow-sm"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear member search"
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {searchQuery.trim() && (
              <div className="absolute top-full left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-2xl ring-1 ring-slate-900/5 z-50">
                {filteredResidents.length > 0 ? (
                  filteredResidents.slice(0, 40).map((r) => {
                    const sl = getMemberSerialForYear(r, selectedYear);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setSelectedResidentId(r.id);
                          setSearchQuery('');
                          setSelectedMonthsToPay([]);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-slate-100 border-b border-slate-100 flex items-center justify-between cursor-pointer"
                      >
                        <div>
                          <span className="font-bold text-slate-900 mr-1.5 font-mono">
                            #{sl}
                          </span>
                          <span className="text-[10px] bg-slate-100 text-slate-600 px-1 py-0.2 rounded font-mono mr-1.5 border border-slate-200">
                            {r.permanentId}
                          </span>
                          <span className="font-semibold text-slate-800">{r.name}</span>
                          {r.englishName && (
                            <span className="text-slate-600 text-[11px] ml-1.5">
                              ({r.englishName})
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] bg-teal-50 text-teal-800 border border-teal-200 px-1.5 py-0.5 rounded font-medium">
                          {getEnrolledStudentsForYear(r, selectedYear).length > 0
                            ? `${getEnrolledStudentsForYear(r, selectedYear).length} Students`
                            : 'Mahallu'}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="p-3 text-xs text-slate-600 text-center">No members matched</div>
                )}
              </div>
            )}
          </div>

          {/* Dedicated Student Name & Class Search Box */}
          <div className="relative w-full sm:w-64 lg:w-72">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-emerald-700">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
            </div>
            <input
              type="text"
              aria-label="Search student name or class"
              value={studentSearchQuery}
              onChange={(e) => setStudentSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && studentSearchQuery.trim() && studentSearchMatches.length > 0) {
                  e.preventDefault();
                  setSelectedResidentId(studentSearchMatches[0].resident.id);
                  setStudentSearchQuery('');
                  setSelectedMonthsToPay([]);
                }
              }}
              placeholder="Search Student Name, Class..."
              className="w-full pl-9 pr-8 py-1.5 text-xs sm:text-sm bg-white border border-emerald-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 shadow-sm"
            />
            {studentSearchQuery && (
              <button
                type="button"
                aria-label="Clear student search"
                onClick={() => setStudentSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {studentSearchQuery.trim() && (
              <StudentSearchDropdown
                year={selectedYear}
                matches={studentSearchMatches}
                onSelect={(match) => {
                  setSelectedResidentId(match.resident.id);
                  setStudentSearchQuery('');
                  setSelectedMonthsToPay([]);
                }}
              />
            )}
          </div>
        </div>

        {/* Quick Navigator with Permanent ID & Current Year Serial */}
        {currentResident ? (
          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <div className="flex items-center gap-1.5">
              <button
                onClick={handlePrevResident}
                className="p-1.5 bg-white border border-slate-300 rounded-md hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                title="Previous Member"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-3 py-1 bg-slate-900 border border-slate-800 rounded-md text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <span>{selectedYear}/#{currentYearSerial}</span>
                <span className="text-[10px] bg-slate-800 text-teal-300 px-1.5 py-0.2 rounded font-mono border border-slate-700">
                  {currentResident.permanentId}
                </span>
              </div>
              <button
                onClick={handleNextResident}
                className="p-1.5 bg-white border border-slate-300 rounded-md hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                title="Next Member"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedResidentId(null);
                  setSelectedMonthsToPay([]);
                }}
                className="p-1.5 bg-white border border-slate-300 rounded-md hover:bg-red-50 hover:border-red-300 text-slate-500 hover:text-red-600 transition cursor-pointer"
                title="Clear Selected Member"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isAdmin && (
              <button
                onClick={() => onOpenEditResident(currentResident.id)}
                className="ml-2 text-xs font-semibold text-teal-700 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-2.5 py-1.5 rounded-md transition cursor-pointer"
              >
                Edit Member
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="px-2.5 py-1 bg-white border border-slate-200 rounded-md text-slate-600">
              {residents.length} Members • Enter Sl # or Name
            </span>
          </div>
        )}
      </div>

      {/* Success Banner */}
      {successMsg && (
        <div className="bg-gradient-to-r from-teal-700 to-teal-800 text-white px-4 py-2 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-teal-300" />
            <span>{successMsg}</span>
          </div>
          <button
            onClick={() => setSuccessMsg(null)}
            className="text-teal-200 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* 3-Column Quick Collection Desk (only shown after selecting/searching a member) */}
      {currentResident ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 rounded-b-2xl">
        {/* COLUMN 1: Resident & Student Manager (4 cols) */}
        <div className="lg:col-span-4 p-5 flex flex-col justify-between">
          <div>
            {/* Header / Identity with Permanent Family ID */}
            <div className="flex items-start justify-between">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-900 text-emerald-400 border border-slate-800 mb-1.5">
                  <span>Sl #{currentYearSerial}</span>
                  <span>•</span>
                  <span className="font-mono text-teal-300">{currentResident.permanentId}</span>
                </div>
                <h2 className="text-xl font-extrabold text-slate-900 font-malayalam tracking-tight leading-snug">
                  {currentResident.name}
                </h2>
                {currentResident.englishName && (
                  <p className="text-xs text-slate-500 font-medium">
                    {currentResident.englishName}
                  </p>
                )}
              </div>
            </div>

            {/* Succession Badges */}
            {currentResident.successions && currentResident.successions.length > 0 && (
              <div className="mt-2.5 space-y-1">
                {currentResident.successions.map((succ, idx) => (
                  <div
                    key={idx}
                    className="bg-blue-50 border border-blue-200 rounded-lg p-2 text-xs text-blue-900 flex items-start gap-1.5"
                  >
                    <History className="w-3.5 h-3.5 text-blue-600 mt-0.5 flex-shrink-0" />
                    <div>
                      <div className="font-bold text-[11px] text-blue-800">
                        Succession ({succ.year}) - {succ.relation}
                      </div>
                      <div className="text-[11px] text-blue-900">
                        Predecessor: <span className="font-medium">{succ.predecessorName}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Address & Contact Info (Area removed) */}
            <div className="mt-3 bg-slate-50 rounded-lg p-2.5 border border-slate-200/80 text-xs space-y-1 text-slate-600">
              {currentResident.houseName && (
                <div className="flex items-center gap-1.5">
                  <Home className="w-3.5 h-3.5 text-slate-400" />
                  <span>{currentResident.houseName}</span>
                </div>
              )}
              {currentResident.phone && (
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>{currentResident.phone}</span>
                </div>
              )}
            </div>

            {/* Dynamic Expected Monthly Fee Badge + Fee Structure */}
            {(() => {
              const deskRule = getFeeRuleForYear(selectedYear, feeRules);
              return (
                <div className="mt-4 p-3 rounded-xl bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white shadow-sm border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase font-semibold text-slate-300 tracking-wider">
                        Expected Fee ({MONTH_NAMES[selectedMonthIdx]} {selectedYear})
                      </span>
                      <div className="text-xl font-extrabold text-emerald-400 flex items-center gap-1.5">
                        <span>{formatCurrency(activeMonthCalculation?.fee || 0)}</span>
                        <span className="text-xs font-normal text-slate-400">/ month</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          activeMonthCalculation?.isExemptNoFee
                            ? 'bg-slate-700 text-slate-200 border border-slate-600'
                            : activeMonthCalculation?.isMahalluRate
                            ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white'
                            : 'bg-teal-600 text-white'
                        }`}
                      >
                        {activeMonthCalculation?.isExemptNoFee
                          ? 'No Mahallu Fee'
                          : activeMonthCalculation?.isMahalluRate
                          ? 'Mahallu Rate'
                          : `${activeMonthCalculation?.activeCount} Studying`}
                      </span>
                    </div>
                  </div>
                  <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between gap-2 flex-wrap text-[10px] text-slate-300">
                    <span>
                      Rate ({selectedYear}): ₹{deskRule.studentFee}/std •{' '}
                      {currentResident.exemptMahalluFee
                        ? 'No Mahallu Fee (₹0)'
                        : `Mahallu ₹${deskRule.mahalluFee}`}
                    </span>
                    {isAdmin && (
                      <label className="inline-flex items-center gap-1 cursor-pointer text-emerald-300 font-semibold">
                        <input
                          type="checkbox"
                          checked={Boolean(currentResident.exemptMahalluFee)}
                          onChange={(e) =>
                            updateResident(currentResident.id, {
                              exemptMahalluFee: e.target.checked,
                            })
                          }
                          className="rounded text-emerald-500"
                        />
                        <span>No Mahallu Fee</span>
                      </label>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Enrolled Students Section */}
            {(() => {
              const yearStudents = getStudentsForYear(currentResident, selectedYear);
              return (
            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1">
                  <GraduationCap className="w-4 h-4 text-emerald-600" />
                  <span>Students ({selectedYear}: {yearStudents.length})</span>
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setIsAddingStudent(!isAddingStudent)}
                    className="text-xs text-emerald-700 hover:text-emerald-900 font-semibold flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isAddingStudent ? 'Cancel' : 'Add Child'}</span>
                  </button>
                )}
              </div>

              {/* Add Student Inline Form (Admin only) */}
              {isAddingStudent && isAdmin && (
                <form
                  onSubmit={handleAddStudentSubmit}
                  className="mb-3 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-2.5 animate-fadeIn shadow-sm"
                >
                  <div className="font-bold text-slate-900 flex items-center justify-between">
                    <span>Enroll New Child:</span>
                    <span className="text-[10px] text-teal-700 font-normal">Active fee rate updates automatically</span>
                  </div>

                  <input
                    type="text"
                    required
                    placeholder="Child Full Name (Malayalam / English)..."
                    value={newStudentName}
                    onChange={(e) => setNewStudentName(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 text-xs"
                  />

                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="text-[10px] font-bold text-slate-800 block mb-0.5">Class:</label>
                      <select
                        aria-label="Student Class"
                        value={newStudentClass}
                        onChange={(e) => setNewStudentClass(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs focus:outline-none"
                      >
                        {CLASSES_LIST.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-800 block mb-0.5">Start Month:</label>
                      <select
                        aria-label="Student Start Month"
                        value={newStudentStartMonth}
                        onChange={(e) => setNewStudentStartMonth(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded px-1.5 py-1 text-xs focus:outline-none"
                      >
                        {MONTH_NAMES.map((m, idx) => (
                          <option key={m} value={idx}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-slate-800 block mb-0.5">Start Year:</label>
                      <input
                        type="number"
                        min="2015"
                        max="2035"
                        value={newStudentStartYear}
                        onChange={(e) => setNewStudentStartYear(Number(e.target.value))}
                        className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono font-bold"
                      />
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-500">
                    Joined date automatically populates matching years with exact month (e.g. Apr 2024 updates 2024 from Apr, plus 2025 &amp; 2026).
                  </p>
                  <button
                    type="submit"
                    className="w-full bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold py-1.5 px-3 rounded-lg text-xs transition cursor-pointer shadow-sm"
                  >
                    Enroll Child & Save
                  </button>
                </form>
              )}

              {/* Students List */}
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {yearStudents.length > 0 ? (
                  yearStudents.map((student) => {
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
                    const hasRejoinHistory = Boolean(student.periods && student.periods.length > 1);

                    return (
                      <div
                        key={student.id}
                        className={`p-2.5 rounded-xl border text-xs flex flex-col gap-1.5 transition ${
                          isStopped
                            ? 'bg-slate-50 border-slate-200 opacity-90'
                            : 'bg-teal-50/40 border-teal-200/80'
                        }`}
                      >
                        {isEditingFull && isAdmin ? (
                          <StudentInlineEditor
                            student={student}
                            onSave={(updates) => {
                              updateStudent(currentResident.id, student.id, updates, selectedYear);
                              setEditingStudentId(null);
                            }}
                            onCancel={() => setEditingStudentId(null)}
                          />
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                {student.photoUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewStudentPhoto({
                                        name: student.name,
                                        className: student.class,
                                        photoUrl: student.photoUrl!,
                                      })
                                    }
                                    className="w-12 h-12 rounded-xl overflow-hidden border border-emerald-200 bg-white shadow-xs flex-shrink-0 cursor-pointer hover:ring-2 hover:ring-emerald-500 transition"
                                    title="Tap to view student photo"
                                  >
                                    <img
                                      src={student.photoUrl}
                                      alt={student.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </button>
                                )}
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                                    <span className="font-malayalam">{student.name}</span>
                                    <span className="bg-teal-100/70 text-teal-900 text-[10px] px-1.5 py-0.2 rounded font-semibold border border-teal-200/60">
                                      {student.class}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    {isStopped ? (
                                      <span className="text-slate-600 font-semibold">
                                        Stopped: {MONTH_NAMES[student.stoppedMonthIdx ?? 0]}{' '}
                                        {student.stoppedYear} • Started{' '}
                                        {MONTH_NAMES[student.joinedMonthIdx ?? 0]} {student.joinedYear}
                                      </span>
                                    ) : (
                                      <span className="text-teal-700 font-medium">
                                        {hasRejoinHistory
                                          ? formatStudentTimelineLabel(student)
                                          : `Studying • Started ${MONTH_NAMES[student.joinedMonthIdx ?? 0]} ${student.joinedYear}`}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {isAdmin && (
                                <div className="flex items-center gap-1 flex-shrink-0 flex-wrap justify-end">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingStudentId(student.id);
                                      setStoppingStudentId(null);
                                      setRestartingStudentId(null);
                                    }}
                                    className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition"
                                    title="Edit Student Name, Class & Join/Stop Date"
                                  >
                                    <Edit2 className="w-2.5 h-2.5" />
                                    <span>Edit</span>
                                  </button>

                                  {isStopped ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRestartingStudentId(isRestarting ? null : student.id);
                                        setStoppingStudentId(null);
                                      }}
                                      className="px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition bg-emerald-700 hover:bg-emerald-800 text-white"
                                    >
                                      {isRestarting ? 'Cancel' : 'Restart / Rejoin'}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setStoppingStudentId(isEditingStop ? null : student.id);
                                        setRestartingStudentId(null);
                                      }}
                                      className="px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition bg-teal-700 hover:bg-teal-800 text-white"
                                    >
                                      {isEditingStop ? 'Cancel' : 'Mark Stopped'}
                                    </button>
                                  )}

                                  {isStopped && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setStopMonth(student.stoppedMonthIdx ?? selectedMonthIdx);
                                        setStopYear(student.stoppedYear ?? selectedYear);
                                        setStoppingStudentId(isEditingStop ? null : student.id);
                                        setRestartingStudentId(null);
                                      }}
                                      className="px-1.5 py-0.5 text-[10px] text-slate-600 hover:text-slate-900 border border-slate-300 rounded cursor-pointer"
                                      title="Change the month student stopped studying"
                                    >
                                      {isEditingStop ? 'Close' : 'Edit Stop'}
                                    </button>
                                  )}

                                  <button
                                    type="button"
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
                                    className="p-1 text-slate-400 hover:text-red-600 transition cursor-pointer"
                                    title={
                                      hasEarlierYears
                                        ? `Remove from Year ${selectedYear}+ (keeps earlier years safe)`
                                        : 'Delete Student'
                                    }
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Safe Delete Options when student exists in earlier years */}
                            {isConfirmingDelete && isAdmin && (
                              <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg space-y-1.5 text-[11px] animate-fadeIn">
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
                                    Remove {selectedYear}+ Only (Keep Earlier)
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
                                    className="px-2 py-1 text-slate-600 hover:text-slate-900 text-[10px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Inline Stop Month & Year Selector */}
                            {isEditingStop && isAdmin && (
                              <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5 animate-fadeIn mt-1">
                                <span className="font-bold text-slate-900 block text-[11px]">
                                  Select Month & Year Student Stopped Studying:
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <div>
                                    <label className="text-[10px] text-slate-600 block mb-0.5 font-semibold">
                                      Stop Month:
                                    </label>
                                    <select
                                      aria-label="Stop Month"
                                      value={stopMonth}
                                      onChange={(e) => setStopMonth(Number(e.target.value))}
                                      className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-xs focus:outline-none"
                                    >
                                      {MONTH_NAMES.map((m, idx) => (
                                        <option key={m} value={idx}>
                                          {m}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="text-[10px] text-slate-600 block mb-0.5 font-semibold">
                                      Stop Year:
                                    </label>
                                    <input
                                      type="number"
                                      aria-label="Stop Year"
                                      min="2015"
                                      max="2035"
                                      value={stopYear}
                                      onChange={(e) => setStopYear(Number(e.target.value))}
                                      className="w-full bg-white border border-slate-300 rounded px-2 py-0.5 text-xs font-mono font-bold"
                                    />
                                  </div>
                                </div>

                                <div className="flex items-center justify-between pt-1">
                                  <span className="text-[10px] text-slate-600">
                                    {currentResident.exemptMahalluFee
                                      ? 'No Mahallu fee (₹0) applies from this month onwards.'
                                      : 'Mahallu fee applies from this month onwards.'}
                                  </span>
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
                                    className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded text-xs transition cursor-pointer"
                                  >
                                    Save Stop Month
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Inline Restart / Rejoin Month & Year Selector */}
                            {isRestarting && isAdmin && (
                              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs space-y-2 animate-fadeIn mt-1">
                                <span className="font-bold text-emerald-950 block text-[11px]">
                                  Select Restart / Rejoin Month & Year:
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <div>
                                    <label className="text-[10px] text-emerald-900 block mb-0.5 font-semibold">
                                      Restart Month:
                                    </label>
                                    <select
                                      aria-label="Restart Month"
                                      value={restartMonth}
                                      onChange={(e) => setRestartMonth(Number(e.target.value))}
                                      className="w-full bg-white border border-emerald-300 rounded px-1.5 py-0.5 text-xs focus:outline-none"
                                    >
                                      {MONTH_NAMES.map((m, idx) => (
                                        <option key={m} value={idx}>
                                          {m}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="text-[10px] text-emerald-900 block mb-0.5 font-semibold">
                                      Restart Year:
                                    </label>
                                    <input
                                      type="number"
                                      min="2015"
                                      max="2035"
                                      value={restartYear}
                                      onChange={(e) => setRestartYear(Number(e.target.value))}
                                      className="w-full bg-white border border-emerald-300 rounded px-2 py-0.5 text-xs font-mono font-bold"
                                    />
                                  </div>
                                </div>
                                <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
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
                                    className="text-[10px] text-blue-700 hover:underline font-semibold cursor-pointer"
                                  >
                                    Undo stop (mistake)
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
                                    className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded text-xs transition cursor-pointer"
                                  >
                                    Save Restart Date
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="bg-slate-50 border border-dashed border-slate-300 rounded-lg p-3 text-center text-xs text-slate-600">
                    No active students enrolled for {selectedYear}. Standard Mahallu monthly rate applies.
                  </div>
                )}
              </div>
            </div>
              );
            })()}
          </div>
        </div>

        {/* COLUMN 2: All-Years History & Pendings (4 cols) */}
        <div className="lg:col-span-4 p-5 bg-slate-50/50 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Annual Breakdown
                </span>
              </div>

              {/* History Year Switcher */}
              <select
                aria-label="Select Annual Breakdown Year"
                value={historyYear}
                onChange={(e) => setHistoryYear(Number(e.target.value))}
                className="bg-white border border-slate-300 text-xs font-bold rounded-md px-2 py-1 text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    Year {y}
                  </option>
                ))}
              </select>
            </div>

            {/* Total All-Years Pending Balance Pill */}
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 mb-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-rose-800 tracking-wider">
                    Total All-Years Due
                  </span>
                  <div className="text-lg font-black text-rose-900">
                    {formatCurrency(allYearsBalance?.totalAllYearsPending || 0)}
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-600 block">
                    Paid All-Time: {formatCurrency(allYearsBalance?.totalAllYearsPaid || 0)}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-600">
                    {historyYear} Due: {formatCurrency(yearlySummaryForHistory?.totalDue || 0)}
                  </span>
                </div>
              </div>
            </div>

            {/* Fee Structure Info for History Year */}
            {(() => {
              const histRule = getFeeRuleForYear(historyYear, feeRules);
              return (
                <div className="mb-3 px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-[10px] text-slate-700 flex items-center justify-between flex-wrap gap-1">
                  <span className="font-bold">
                    {historyYear} Rate: ₹{histRule.studentFee}/std •{' '}
                    {currentResident.exemptMahalluFee
                      ? 'No Mahallu Fee (₹0)'
                      : `Mahallu ₹${histRule.mahalluFee}`}
                  </span>
                  <span className="text-slate-500">
                    Expected: {formatCurrency(yearlySummaryForHistory?.totalExpected || 0)}
                  </span>
                </div>
              );
            })()}

            {/* List of 12 Months for historyYear */}
            <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
              {yearlySummaryForHistory?.months.map((mStatus) => {
                const isPaid = mStatus.paid;
                const isNoFee = !isPaid && mStatus.isExemptNoFee;
                const histRule = getFeeRuleForYear(historyYear, feeRules);
                const histSerial = getMemberSerialForYear(currentResident, historyYear);
                const tierDetail = mStatus.isExemptNoFee
                  ? 'No Mahallu Fee • ₹0'
                  : mStatus.isMahalluRate
                  ? `Mahallu • ₹${histRule.mahalluFee}`
                  : `${mStatus.activeStudentCount} Std × ₹${histRule.studentFee}`;

                return (
                  <div
                    key={mStatus.monthKey}
                    className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between transition ${
                      isPaid
                        ? 'bg-teal-50/70 border-teal-200 text-teal-950'
                        : isNoFee
                        ? 'bg-slate-50 border-slate-200 text-slate-500'
                        : 'bg-white border-slate-200 hover:border-slate-400 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isPaid ? 'bg-teal-500' : isNoFee ? 'bg-slate-300' : 'bg-rose-500'
                        }`}
                      />
                      <div>
                        <div className="font-bold flex items-center gap-1.5 flex-wrap">
                          <span>{mStatus.monthName}</span>
                          <span className="text-[10px] text-slate-500 font-normal">
                            ({tierDetail})
                          </span>
                        </div>
                        {isPaid && mStatus.paymentDetails && (
                          <div className="text-[10px] text-teal-700">
                            Book {mStatus.paymentDetails.receiptBook} • #{mStatus.paymentDetails.receiptSheet} • {mStatus.paymentDetails.staff}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isPaid ? (
                        <div className="flex items-center gap-1.5">
                          <span className="bg-teal-600 text-white font-bold px-2 py-0.5 rounded text-[11px]">
                            PAID ₹{mStatus.paidAmount}
                          </span>
                          {mStatus.paymentDetails && (
                            <button
                              type="button"
                              onClick={() =>
                                onShowReceipt({
                                  receiptNo: mStatus.paymentDetails!.receiptSheet,
                                  receiptBook: mStatus.paymentDetails!.receiptBook,
                                  collector: mStatus.paymentDetails!.staff,
                                  residentName: currentResident.name,
                                  folio: `${historyYear}/#${histSerial} (${currentResident.permanentId})`,
                                  monthsSpan: mStatus.paymentDetails!.monthsPaidSpan || `${mStatus.monthName} ${historyYear}`,
                                  amount: mStatus.paidAmount,
                                  date: mStatus.paymentDetails!.date,
                                  residentId: currentResident.id,
                                  residentPhone: currentResident.phone,
                                  permanentId: currentResident.permanentId,
                                })
                              }
                              className="text-teal-700 hover:text-teal-900 p-0.5 cursor-pointer"
                              title="View Official Receipt Slip"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                deletePayment(
                                  currentResident.id,
                                  mStatus.monthKey,
                                  mStatus.paymentDetails?.paymentGroupId
                                )
                              }
                              aria-label={`Reverse payment for ${mStatus.monthName}`}
                              className="text-slate-600 hover:text-red-700 p-0.5 cursor-pointer"
                              title="Reverse Payment"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ) : isNoFee ? (
                        <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded text-[11px] border border-slate-200">
                          NO FEE ₹0
                        </span>
                      ) : (
                        <span className="bg-rose-50 text-rose-700 font-bold px-2 py-0.5 rounded text-[11px] border border-rose-200">
                          PENDING ₹{mStatus.expectedFee}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* COLUMN 3: Multi-Month Collection Form (4 cols) - Notes section removed */}
        <div className="lg:col-span-4 p-5 flex flex-col justify-between bg-white">
          <form onSubmit={handlePaymentSubmit}>
            <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                <span>Multi-Month Collection Desk</span>
              </span>
              <div className="flex items-center gap-1 flex-wrap">
                {payYears.map((y) => {
                  const cnt = selectedMonthsToPay.filter((i) => i.year === y).length;
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setDeskPayYear(y)}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold border transition cursor-pointer ${
                        deskPayYear === y
                          ? 'bg-slate-900 text-emerald-400 border-slate-900'
                          : cnt > 0
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                          : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {y}
                      {cnt > 0 ? ` (${cnt})` : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Unpaid Month Selection Grid */}
            <div className="mb-3">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-slate-700">Select Months to Pay:</span>
                <span className="text-[11px] text-slate-600">
                  {selectedMonthsToPay.length} selected
                </span>
              </div>

              {/* Quick Presets */}
              <div className="flex items-center gap-1 flex-wrap mb-2">
                <button
                  type="button"
                  onClick={selectUpToCurrent}
                  className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] rounded font-medium cursor-pointer"
                >
                  Up to {MONTH_SHORT_NAMES[selectedMonthIdx]}
                </button>
                <button
                  type="button"
                  onClick={selectNext3}
                  className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] rounded font-medium cursor-pointer"
                >
                  Next 3 Mos
                </button>
                <button
                  type="button"
                  onClick={selectNext6}
                  className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] rounded font-medium cursor-pointer"
                >
                  Next 6 Mos
                </button>
                <button
                  type="button"
                  onClick={selectAllUnpaid}
                  className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] rounded font-medium cursor-pointer"
                >
                  All Unpaid
                </button>
                {selectedMonthsToPay.length > 0 && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="px-2 py-0.5 bg-red-50 hover:bg-red-100 text-red-600 text-[10px] rounded font-medium cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* 12-Month Check Grid */}
              <div className="grid grid-cols-4 gap-1.5">
                {MONTH_SHORT_NAMES.map((mShort, idx) => {
                  const monthKey = `${MONTH_NAMES[idx]} ${deskPayYear}`;
                  const isAlreadyPaid = currentResident.months[monthKey]?.paid;
                  const isChecked = selectedMonthsToPay.some(
                    (i) => i.year === deskPayYear && i.monthIdx === idx
                  );
                  const { fee, activeCount, isExemptNoFee } = calculateMonthlyFee(
                    currentResident,
                    deskPayYear,
                    idx,
                    feeRules
                  );

                  return (
                    <button
                      type="button"
                      key={mShort}
                      disabled={isAlreadyPaid}
                      onClick={() => toggleMonthSelection(idx)}
                      className={`p-1.5 rounded-lg text-center border text-xs font-semibold transition cursor-pointer flex flex-col items-center ${
                        isAlreadyPaid
                          ? 'bg-teal-50 text-teal-800 border-teal-200 opacity-60 cursor-not-allowed'
                          : isChecked
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white border-emerald-600 shadow-sm font-bold ring-2 ring-emerald-300/60'
                          : isExemptNoFee
                          ? 'bg-slate-100 text-slate-600 border-slate-200'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                      }`}
                    >
                      <span>{mShort}</span>
                      <span className="text-[10px] font-normal opacity-85">
                        {isAlreadyPaid
                          ? 'Paid'
                          : isExemptNoFee
                          ? '₹0 Exempt'
                          : `${activeCount > 0 ? `${activeCount}S ` : ''}₹${fee}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Total Banner */}
            <div className="p-3 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 border border-slate-800 rounded-xl mb-3 flex items-center justify-between text-white shadow-sm">
              <div>
                <span className="text-[11px] font-semibold text-slate-300 block">
                  Total Multi-Month Amount:
                </span>
                <span className="text-[11px] text-teal-300">
                  {selectedMonthsToPay.length > 0
                    ? formatCrossYearMonthsSpan(selectedMonthsToPay)
                    : 'No months selected'}
                </span>
              </div>
              <div className="text-2xl font-black text-emerald-400">
                {formatCurrency(multiMonthTotal)}
              </div>
            </div>

            {/* Form Fields: Collector, Book, Sheet, Date (Notes/Slip removed) */}
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-0.5">
                  Collector Usthad:
                </label>
                {isAdmin ? (
                  <select
                    aria-label="Select Collector Usthad"
                    value={selectedCollectorId}
                    onChange={(e) => handleCollectorChange(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium focus:ring-1 focus:ring-emerald-500"
                  >
                    {collectors.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.receiptBook})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="w-full bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-bold text-slate-800 flex items-center justify-between select-none">
                    <span className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{defaultCol?.name || currentUser.name}</span>
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-300 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                      {defaultCol?.receiptBook || currentUser.assignedBook}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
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
                    className={`w-full border rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                      !isAdmin
                        ? 'bg-slate-100 text-slate-700 border-slate-200 cursor-not-allowed select-none'
                        : 'bg-slate-50 border-slate-300'
                    }`}
                    placeholder="Book #1"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-0.5">
                    Sheet No (Auto):
                  </label>
                  <input
                    type="text"
                    required
                    value={receiptSheet}
                    onChange={(e) => setReceiptSheet(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900"
                    placeholder="143"
                  />
                  {(() => {
                    const activeCol = collectors.find((c) => c.id === selectedCollectorId);
                    const expectedSheetNo = activeCol ? activeCol.currentReceiptNo : 1;
                    const enteredSheetNum = parseInt(receiptSheet, 10);
                    const hasMismatch = !isNaN(enteredSheetNum) && enteredSheetNum !== expectedSheetNo;

                    if (hasMismatch) {
                      return (
                        <div className="mt-1 text-[10px] leading-tight text-rose-800 bg-rose-50 p-1 rounded border border-rose-200">
                          {enteredSheetNum > expectedSheetNo
                            ? `⚠️ Out of sequence: Expected #${expectedSheetNo} (${enteredSheetNum - expectedSheetNo} skipped)`
                            : `⚠️ Lower sheet: Expected #${expectedSheetNo}`}
                        </div>
                      );
                    }
                    if (!isNaN(enteredSheetNum)) {
                      return (
                        <div className="mt-1 text-[10px] text-teal-700 font-medium">
                          ✓ Next sequential sheet #{expectedSheetNo}
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-0.5">
                  Payment Date:
                </label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                />
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={selectedMonthsToPay.length === 0}
                  className={`w-full py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer ${
                    selectedMonthsToPay.length > 0
                      ? 'bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white shadow-emerald-900/20 active:scale-[0.98]'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    ADD PAYMENT ({formatCurrency(multiMonthTotal)})
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
      ) : (
        <div className="px-4 py-4 sm:px-6 bg-white rounded-b-2xl flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">
                Enter a Serial Number (Sl #), Permanent ID, or Member Name above
              </p>
              <p className="text-[11px] text-slate-600">
                No member is opened automatically. Search above or click any row in the Master Ledger below.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md border border-slate-200 shrink-0">
            {residents.length} Members in Register
          </span>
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
            <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 text-white px-4 py-2.5 flex items-center justify-between">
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
                className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex justify-center">
              <img
                src={previewStudentPhoto.photoUrl}
                alt={previewStudentPhoto.name}
                className="w-56 h-56 rounded-2xl object-cover border-2 border-emerald-500/40 shadow-md bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
