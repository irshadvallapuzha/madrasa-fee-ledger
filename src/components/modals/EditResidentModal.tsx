import React, { useState, useEffect, useRef } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { CLASSES_LIST, MONTH_NAMES, Student, Succession } from '../../types';
import {
  X,
  Edit,
  Edit2,
  Trash2,
  GraduationCap,
  History,
  AlertTriangle,
  ShieldAlert,
  BookOpen,
} from 'lucide-react';
import { StudentInlineEditor } from '../StudentInlineEditor';
import {
  calculateMonthlyFee,
  formatStudentTimelineLabel,
  getFeeRuleForYear,
  getStudentsForYear,
  studentExistsInEarlierYear,
} from '../../utils/feeCalculator';

interface EditResidentModalProps {
  isOpen: boolean;
  residentId: string | null;
  onClose: () => void;
}

export const EditResidentModal: React.FC<EditResidentModalProps> = ({
  isOpen,
  residentId,
  onClose,
}) => {
  const {
    residents,
    years,
    feeRules,
    selectedYear,
    selectedMonthIdx,
    currentUser,
    getMemberSerialForYear,
    updateResident,
    deleteResident,
    addStudent,
    updateStudent,
    toggleStudentStatus,
    restartStudent,
    deleteStudent,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const resident = residents.find((r) => r.id === residentId);

  const [name, setName] = useState('');
  const [englishName, setEnglishName] = useState('');
  const [houseName, setHouseName] = useState('');
  const [phone, setPhone] = useState('');
  const [yearlySerial, setYearlySerial] = useState<number>(1);
  const [exemptMahalluFee, setExemptMahalluFee] = useState(false);
  const [openingArrears, setOpeningArrears] = useState<string>('');
  const [oldLedgerName, setOldLedgerName] = useState<string>('');
  const [oldLedgerPageNo, setOldLedgerPageNo] = useState<string>('');
  const [oldLedgerOrderNo, setOldLedgerOrderNo] = useState<string>('');

  // Succession
  const [hasSuccession, setHasSuccession] = useState(false);
  const [predecessorName, setPredecessorName] = useState('');
  const [relation, setRelation] = useState('');
  const [successionYear, setSuccessionYear] = useState<number>(selectedYear);

  // New Student inline (default January = full year)
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentClass, setNewStudentClass] = useState<string>('Class 1');
  const [newStudentStartMonth, setNewStudentStartMonth] = useState<number>(0);
  const [newStudentStartYear, setNewStudentStartYear] = useState<number>(selectedYear);

  // Student inline full edit state & draft sync
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [pendingStudentDraft, setPendingStudentDraft] = useState<{
    studentId: string;
    updates: Partial<Student>;
  } | null>(null);

  // Stop / Restart month state per student
  const [editingStopStudentId, setEditingStopStudentId] = useState<string | null>(null);
  const [studentStopMonth, setStudentStopMonth] = useState<number>(selectedMonthIdx);
  const [studentStopYear, setStudentStopYear] = useState<number>(selectedYear);
  const [restartingStudentId, setRestartingStudentId] = useState<string | null>(null);
  const [studentRestartMonth, setStudentRestartMonth] = useState<number>(selectedMonthIdx);
  const [studentRestartYear, setStudentRestartYear] = useState<number>(selectedYear);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);

  // Delete confirm state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [reorderOnDelete, setReorderOnDelete] = useState(true);
  const deleteConfirmRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (showDeleteConfirm) {
      setTimeout(() => {
        deleteConfirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 40);
    }
  }, [showDeleteConfirm]);

  useEffect(() => {
    setEditingStudentId(null);
    setPendingStudentDraft(null);
    setEditingStopStudentId(null);
    setRestartingStudentId(null);
    setConfirmDeleteStudentId(null);
    setShowDeleteConfirm(false);
    setReorderOnDelete(true);
    setNewStudentStartMonth(0);
    setNewStudentStartYear(selectedYear);
    setStudentStopMonth(selectedMonthIdx);
    setStudentStopYear(selectedYear);
    setStudentRestartMonth(selectedMonthIdx);
    setStudentRestartYear(selectedYear);
  }, [residentId, isOpen, selectedYear, selectedMonthIdx]);

  useEffect(() => {
    if (resident) {
      setName(resident.name);
      setEnglishName(resident.englishName || '');
      setHouseName(resident.houseName || '');
      setPhone(resident.phone || '');
      setYearlySerial(getMemberSerialForYear(resident, selectedYear));
      setExemptMahalluFee(Boolean(resident.exemptMahalluFee));
      setOpeningArrears(
        resident.openingArrears !== undefined && resident.openingArrears !== null
          ? String(resident.openingArrears)
          : ''
      );
      setOldLedgerName(resident.oldLedgerName || '');
      setOldLedgerPageNo(resident.oldLedgerPageNo || '');
      setOldLedgerOrderNo(resident.oldLedgerOrderNo || '');

      if (resident.successions && resident.successions.length > 0) {
        const succ = resident.successions[0];
        setHasSuccession(true);
        setPredecessorName(succ.predecessorName);
        setRelation(succ.relation);
        setSuccessionYear(succ.year);
      } else {
        setHasSuccession(false);
        setPredecessorName('');
        setRelation('');
        setSuccessionYear(selectedYear);
      }
    }
  }, [resident, selectedYear, getMemberSerialForYear]);

  if (!isOpen || !resident) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;

    if (editingStudentId && pendingStudentDraft && pendingStudentDraft.studentId === editingStudentId) {
      updateStudent(resident.id, editingStudentId, pendingStudentDraft.updates, selectedYear);
      setEditingStudentId(null);
      setPendingStudentDraft(null);
    }

    let successions: Succession[] = [];
    if (hasSuccession && predecessorName.trim()) {
      successions = [
        {
          year: successionYear,
          predecessorName: predecessorName.trim(),
          successorName: name.trim(),
          relation: relation.trim(),
        },
      ];
    }

    const parsedArrears =
      openingArrears.trim() === ''
        ? undefined
        : Math.max(0, Number(openingArrears) || 0);

    updateResident(resident.id, {
      name: name.trim(),
      englishName: englishName.trim() || undefined,
      houseName: houseName.trim() || undefined,
      phone: phone.trim() || undefined,
      exemptMahalluFee,
      openingArrears: parsedArrears,
      oldLedgerName: oldLedgerName.trim() || undefined,
      oldLedgerPageNo: oldLedgerPageNo.trim() || undefined,
      oldLedgerOrderNo: oldLedgerOrderNo.trim() || undefined,
      yearlySerials: {
        ...(resident.yearlySerials || {}),
        [selectedYear]: yearlySerial,
      },
      successions,
    });

    onClose();
  };

  const handleAddNewStudent = () => {
    if (!newStudentName.trim() || !resident) return;
    addStudent(
      resident.id,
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
  };

  const handleDeleteResidentAction = () => {
    deleteResident(resident.id, reorderOnDelete);
    setShowDeleteConfirm(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full flex flex-col max-h-[92dvh] sm:max-h-[90vh] overflow-hidden border border-slate-200 animate-fadeIn">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              <Edit className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg">
                Edit Member Details
              </h3>
              <p className="text-xs text-slate-400">
                Permanent ID: {resident.permanentId} • {selectedYear}/#{yearlySerial}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 space-y-4 flex-1 min-h-0 overflow-y-auto text-xs">
          {!isAdmin ? (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-rose-800 font-semibold">
              <ShieldAlert className="w-5 h-5 flex-shrink-0 text-rose-600" />
              <span>Only Admin accounts have permission to edit member and student details.</span>
            </div>
          ) : (
          <form id="edit-resident-form" onSubmit={handleSave} className="space-y-3">
            {/* Sl No for this year */}
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
              <div>
                <span className="font-bold text-emerald-950 block">Register Serial ({selectedYear}):</span>
                <span className="text-[10px] text-emerald-700">Permanent ID: {resident.permanentId} (Never changes)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-700">Sl #:</span>
                <input
                  type="number"
                  min="1"
                  value={yearlySerial}
                  onChange={(e) => setYearlySerial(Number(e.target.value))}
                  className="w-16 px-2 py-1 bg-white border border-emerald-300 rounded font-bold font-mono text-center text-emerald-950"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Resident Name (Malayalam)*:
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm font-malayalam focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">English Name:</label>
                <input
                  type="text"
                  value={englishName}
                  onChange={(e) => setEnglishName(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">House Name:</label>
                <input
                  type="text"
                  value={houseName}
                  onChange={(e) => setHouseName(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Phone:</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            {/* Fee Tier & Mahallu Exemption */}
            {(() => {
              const yearRule = getFeeRuleForYear(selectedYear, feeRules);
              const previewResident = { ...resident, exemptMahalluFee };
              const monthCalc = calculateMonthlyFee(
                previewResident,
                selectedYear,
                selectedMonthIdx,
                feeRules
              );
              return (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between flex-wrap gap-1 text-[11px]">
                    <span className="font-bold text-slate-800">
                      Fee Structure ({selectedYear}): ₹{yearRule.studentFee}/std •{' '}
                      {exemptMahalluFee ? 'No Mahallu Fee (₹0)' : `Mahallu ₹${yearRule.mahalluFee}`}
                    </span>
                    <span className="font-extrabold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                      {MONTH_NAMES[selectedMonthIdx].slice(0, 3)}: ₹{monthCalc.fee} (
                      {monthCalc.activeCount > 0
                        ? `${monthCalc.activeCount} Std`
                        : monthCalc.isExemptNoFee
                        ? 'No Fee'
                        : 'Mahallu'}
                      )
                    </span>
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer font-semibold text-slate-700 text-[11px]">
                    <input
                      type="checkbox"
                      checked={exemptMahalluFee}
                      onChange={(e) => setExemptMahalluFee(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-500"
                    />
                    <span>
                      No Mahallu Fee (Student-Only — charges ₹0 in months before joining or while stopped)
                    </span>
                  </label>
                </div>
              );
            })()}

            {/* Dues Until 2025 (Pre-2025 Old Physical Ledger) */}
            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-amber-950 text-xs flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                  <span>Dues Until 2025 (Old Physical Ledger)</span>
                </span>
                <span className="text-[10px] font-semibold text-amber-800">
                  Shown separately from 2025+ years
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Total Due Until 2025 (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={openingArrears}
                    onChange={(e) => setOpeningArrears(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg font-bold tabular-nums text-slate-900"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                    Old Ledger Name (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Name written in old ledger"
                    value={oldLedgerName}
                    onChange={(e) => setOldLedgerName(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg font-malayalam"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                    Ledger Page No (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 42"
                    value={oldLedgerPageNo}
                    onChange={(e) => setOldLedgerPageNo(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-700 block mb-1">
                    Order No on Page (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 8"
                    value={oldLedgerOrderNo}
                    onChange={(e) => setOldLedgerOrderNo(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white border border-amber-200 rounded-lg tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Succession Section */}
            <div className="pt-2 border-t border-slate-200">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 mb-2">
                <input
                  type="checkbox"
                  checked={hasSuccession}
                  onChange={(e) => setHasSuccession(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <History className="w-3.5 h-3.5 text-blue-600" />
                <span>Configure Succession (Predecessor / Inherited Dues)</span>
              </label>

              {hasSuccession && (
                <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2 text-xs">
                  <div>
                    <label className="font-semibold text-blue-900 block mb-0.5">
                      Predecessor Name:
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Late Father Name"
                      value={predecessorName}
                      onChange={(e) => setPredecessorName(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-semibold text-blue-900 block mb-0.5">
                        Relationship:
                      </label>
                      <input
                        type="text"
                        placeholder="s/o Late Mustafa"
                        value={relation}
                        onChange={(e) => setRelation(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-blue-900 block mb-0.5">
                        Year:
                      </label>
                      <input
                        type="number"
                        value={successionYear}
                        onChange={(e) => setSuccessionYear(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Students Management */}
            {(() => {
              const yearStudents = getStudentsForYear(resident, selectedYear);
              return (
            <div className="pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-emerald-700" />
                  <span>Enrolled Students — {selectedYear} ({yearStudents.length})</span>
                </span>
                <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">
                  Saved separately for {selectedYear}
                </span>
              </div>

              {/* Add Child */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 mb-2">
                <input
                  type="text"
                  placeholder="New child name..."
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  className="sm:col-span-4 px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                />
                <select
                  aria-label="New student class"
                  value={newStudentClass}
                  onChange={(e) => setNewStudentClass(e.target.value)}
                  className="sm:col-span-3 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-xs"
                >
                  {CLASSES_LIST.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="New student start month"
                  value={newStudentStartMonth}
                  onChange={(e) => setNewStudentStartMonth(Number(e.target.value))}
                  className="sm:col-span-2 bg-slate-50 border border-slate-300 rounded-lg px-1.5 py-1 text-xs"
                  title="Start Month (Jan = full year, or pick e.g. Apr)"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m.slice(0, 3)}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={2015}
                  max={2035}
                  value={newStudentStartYear}
                  onChange={(e) => setNewStudentStartYear(Number(e.target.value))}
                  className="sm:col-span-1 bg-slate-50 border border-slate-300 rounded-lg px-1 py-1 text-xs font-mono text-center"
                  title="Start Year"
                />
                <button
                  type="button"
                  onClick={handleAddNewStudent}
                  className="sm:col-span-2 px-2.5 py-1 bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer text-center"
                >
                  Add
                </button>
              </div>
              <p className="text-[10px] text-slate-500 mb-2">
                Tip: Joined date syncs exact month across matching years (e.g. Apr 2024 adds to 2024 from Apr, plus 2025 &amp; 2026).
              </p>

              {/* Existing Students List */}
              <div className="space-y-2">
                {yearStudents.map((student) => {
                  const isStopped =
                    student.stoppedYear !== null && student.stoppedMonthIdx !== null;
                  const isEditingStop = editingStopStudentId === student.id;
                  const isRestarting = restartingStudentId === student.id;
                  const isConfirmingDelete = confirmDeleteStudentId === student.id;
                  const hasEarlierYears = studentExistsInEarlierYear(
                    resident,
                    student.id,
                    selectedYear,
                    years
                  );
                  const isEditingFull = editingStudentId === student.id;
                  const hasRejoinHistory = Boolean(student.periods && student.periods.length > 1);

                  return (
                    <div
                      key={student.id}
                      className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs flex flex-col gap-2"
                    >
                      {isEditingFull ? (
                        <StudentInlineEditor
                          student={student}
                          onDraftChange={(updates) =>
                            setPendingStudentDraft({ studentId: student.id, updates })
                          }
                          onSave={(updates) => {
                            updateStudent(resident.id, student.id, updates, selectedYear);
                            setEditingStudentId(null);
                            setPendingStudentDraft(null);
                          }}
                          onCancel={() => {
                            setEditingStudentId(null);
                            setPendingStudentDraft(null);
                          }}
                        />
                      ) : (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 font-malayalam truncate">
                                {student.name}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Class: {student.class} • Status:{' '}
                                {isStopped ? (
                                  <span className="text-slate-600 font-bold">
                                    Stopped ({MONTH_NAMES[student.stoppedMonthIdx ?? 0]} {student.stoppedYear}) • Started{' '}
                                    {MONTH_NAMES[student.joinedMonthIdx ?? 0]} {student.joinedYear}
                                  </span>
                                ) : (
                                  <span className="text-emerald-700 font-bold">
                                    {hasRejoinHistory
                                      ? formatStudentTimelineLabel(student)
                                      : `Studying (Started ${MONTH_NAMES[student.joinedMonthIdx ?? 0]} ${student.joinedYear})`}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStudentId(student.id);
                                  setEditingStopStudentId(null);
                                  setRestartingStudentId(null);
                                }}
                                className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                title="Edit Student Name, Class & Dates"
                              >
                                <Edit2 className="w-2.5 h-2.5" />
                                <span>Edit</span>
                              </button>

                              {isStopped ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRestartingStudentId(isRestarting ? null : student.id);
                                    setEditingStopStudentId(null);
                                  }}
                                  className="px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                  {isRestarting ? 'Cancel' : 'Restart'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingStopStudentId(isEditingStop ? null : student.id);
                                    setRestartingStudentId(null);
                                  }}
                                  className="px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                >
                                  {isEditingStop ? 'Cancel' : 'Stop'}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  if (hasEarlierYears) {
                                    setConfirmDeleteStudentId(
                                      isConfirmingDelete ? null : student.id
                                    );
                                    setEditingStopStudentId(null);
                                    setRestartingStudentId(null);
                                  } else {
                                    deleteStudent(resident.id, student.id, selectedYear, false);
                                  }
                                }}
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                title={
                                  hasEarlierYears
                                    ? `Remove from Year ${selectedYear}+ (keeps earlier years safe)`
                                    : 'Delete Student'
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Safe Delete Options when student exists in earlier years */}
                          {isConfirmingDelete && (
                            <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg space-y-1.5 text-[11px]">
                              <span className="font-bold text-rose-900 block">
                                Keep earlier years (before {selectedYear}) or delete everywhere?
                              </span>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteStudent(resident.id, student.id, selectedYear, false);
                                    setConfirmDeleteStudentId(null);
                                  }}
                                  className="px-2 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded font-bold text-[10px] cursor-pointer"
                                >
                                  Remove {selectedYear}+ Only (Keep Earlier)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteStudent(resident.id, student.id, selectedYear, true);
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

                          {/* Stop Month/Year Selector */}
                          {isEditingStop && (
                            <div className="p-2 bg-white border border-slate-200 rounded flex items-center justify-between gap-1 text-[11px]">
                              <span className="font-semibold text-slate-900">Stop Date:</span>
                              <div className="flex items-center gap-1">
                                <select
                                  aria-label="Student stopped month"
                                  value={studentStopMonth}
                                  onChange={(e) => setStudentStopMonth(Number(e.target.value))}
                                  className="bg-white border border-slate-300 rounded px-1.5 py-0.5 text-xs"
                                >
                                  {MONTH_NAMES.map((m, idx) => (
                                    <option key={m} value={idx}>
                                      {m.slice(0, 3)}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  min="2015"
                                  max="2035"
                                  value={studentStopYear}
                                  onChange={(e) => setStudentStopYear(Number(e.target.value))}
                                  className="w-16 bg-white border border-slate-300 rounded px-1 py-0.5 text-xs font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    toggleStudentStatus(
                                      resident.id,
                                      student.id,
                                      Number(studentStopYear),
                                      Number(studentStopMonth),
                                      selectedYear
                                    );
                                    setEditingStopStudentId(null);
                                  }}
                                  className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-[10px] cursor-pointer"
                                >
                                  Save Stop
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Restart / Rejoin Month/Year Selector */}
                          {isRestarting && (
                            <div className="p-2 bg-emerald-50 border border-emerald-200 rounded space-y-1.5 text-[11px]">
                              <div className="flex items-center justify-between gap-1 flex-wrap">
                                <span className="font-bold text-emerald-950">Restart / Rejoin From:</span>
                                <div className="flex items-center gap-1">
                                  <select
                                    aria-label="Student restart month"
                                    value={studentRestartMonth}
                                    onChange={(e) => setStudentRestartMonth(Number(e.target.value))}
                                    className="bg-white border border-emerald-300 rounded px-1.5 py-0.5 text-xs"
                                  >
                                    {MONTH_NAMES.map((m, idx) => (
                                      <option key={m} value={idx}>
                                        {m.slice(0, 3)}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    min="2015"
                                    max="2035"
                                    value={studentRestartYear}
                                    onChange={(e) => setStudentRestartYear(Number(e.target.value))}
                                    className="w-16 bg-white border border-emerald-300 rounded px-1 py-0.5 text-xs font-mono"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      restartStudent(
                                        resident.id,
                                        student.id,
                                        Number(studentRestartYear),
                                        Number(studentRestartMonth),
                                        selectedYear
                                      );
                                      setRestartingStudentId(null);
                                    }}
                                    className="px-2 py-0.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-bold text-[10px] cursor-pointer"
                                  >
                                    Save Restart
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-slate-600">
                                <span>Keeps earlier stopped months unpaid/exempt cleanly.</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    toggleStudentStatus(
                                      resident.id,
                                      student.id,
                                      null,
                                      null,
                                      selectedYear
                                    );
                                    setRestartingStudentId(null);
                                  }}
                                  className="text-blue-700 hover:underline font-semibold cursor-pointer"
                                >
                                  Undo stop (mistake)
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
            </div>
              );
            })()}
          </form>
          )}

          {/* Delete Confirm Prompt */}
          {showDeleteConfirm && isAdmin && (
            <div
              ref={deleteConfirmRef}
              className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-3 animate-fadeIn"
            >
              <div className="flex items-center gap-2 text-red-800 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span>Are you sure you want to delete this record?</span>
              </div>
              <p className="text-xs text-red-700">
                This will delete member #{yearlySerial} ({resident.name}, {resident.permanentId}) and all attached payment history.
              </p>

              {/* Serial Order Permission Option */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-bold text-slate-800 block">
                  After removing, how should Sl numbers ({selectedYear}) be arranged?
                </span>
                <label
                  className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                    reorderOnDelete
                      ? 'bg-white border-emerald-500 ring-1 ring-emerald-400'
                      : 'bg-white/80 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="deleteReorderMode"
                    checked={reorderOnDelete}
                    onChange={() => setReorderOnDelete(true)}
                    className="mt-0.5 text-emerald-700"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block text-[11px]">
                      Set remaining members in order (1, 2, 3...) for {selectedYear}
                    </span>
                    <span className="text-[10px] text-slate-600 block">
                      Shifts following members up by 1 to remove the gap (best when deleting a repeated/duplicate entry).
                    </span>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                    !reorderOnDelete
                      ? 'bg-white border-blue-500 ring-1 ring-blue-400'
                      : 'bg-white/80 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="deleteReorderMode"
                    checked={!reorderOnDelete}
                    onChange={() => setReorderOnDelete(false)}
                    className="mt-0.5 text-blue-700"
                  />
                  <div>
                    <span className="font-bold text-slate-900 block text-[11px]">
                      Keep existing Sl numbers unchanged (leave a gap)
                    </span>
                    <span className="text-[10px] text-slate-600 block">
                      Removes only this entry without changing any other member&apos;s Sl #.
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDeleteResidentAction}
                  className="px-3.5 py-1.5 bg-red-600 text-white font-bold rounded-lg text-xs hover:bg-red-700 cursor-pointer shadow-sm"
                >
                  Yes, Delete Permanently
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="bg-slate-100 px-4 sm:px-5 py-3 border-t border-slate-200 flex items-center justify-between flex-shrink-0">
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="text-xs text-red-600 hover:text-red-800 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Member</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 bg-white rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {isAdmin ? 'Cancel' : 'Close'}
            </button>
            {isAdmin && (
              <button
                type="submit"
                form="edit-resident-form"
                className="px-5 py-2 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow cursor-pointer"
              >
                Save Changes
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
