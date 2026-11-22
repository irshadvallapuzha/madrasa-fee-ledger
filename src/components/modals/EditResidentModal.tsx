import React, { useState, useEffect } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { CLASSES_LIST, MONTH_NAMES, Student, Succession } from '../../types';
import {
  X,
  Edit,
  Trash2,
  GraduationCap,
  History,
  AlertTriangle,
} from 'lucide-react';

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
    selectedYear,
    selectedMonthIdx,
    getMemberSerialForYear,
    updateResident,
    deleteResident,
    addStudent,
    updateStudent,
    toggleStudentStatus,
    deleteStudent,
  } = useMadrasa();

  const resident = residents.find((r) => r.id === residentId);

  const [name, setName] = useState('');
  const [englishName, setEnglishName] = useState('');
  const [houseName, setHouseName] = useState('');
  const [phone, setPhone] = useState('');
  const [yearlySerial, setYearlySerial] = useState<number>(1);

  // Succession
  const [hasSuccession, setHasSuccession] = useState(false);
  const [predecessorName, setPredecessorName] = useState('');
  const [relation, setRelation] = useState('');
  const [successionYear, setSuccessionYear] = useState<number>(selectedYear);

  // New Student inline
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentClass, setNewStudentClass] = useState<string>('Class 1');
  const [newStudentStartMonth, setNewStudentStartMonth] = useState<number>(selectedMonthIdx);
  const [newStudentStartYear, setNewStudentStartYear] = useState<number>(selectedYear);

  // Stop month state per student
  const [editingStopStudentId, setEditingStopStudentId] = useState<string | null>(null);
  const [studentStopMonth, setStudentStopMonth] = useState<number>(selectedMonthIdx);
  const [studentStopYear, setStudentStopYear] = useState<number>(selectedYear);

  // Delete confirm state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    if (resident) {
      setName(resident.name);
      setEnglishName(resident.englishName || '');
      setHouseName(resident.houseName || '');
      setPhone(resident.phone || '');
      setYearlySerial(getMemberSerialForYear(resident, selectedYear));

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

    updateResident(resident.id, {
      name: name.trim(),
      englishName: englishName.trim() || undefined,
      houseName: houseName.trim() || undefined,
      phone: phone.trim() || undefined,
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
    addStudent(resident.id, {
      name: newStudentName.trim(),
      class: newStudentClass,
      joinedYear: Number(newStudentStartYear) || selectedYear,
      joinedMonthIdx: Number(newStudentStartMonth) || 0,
      stoppedYear: null,
      stoppedMonthIdx: null,
    });
    setNewStudentName('');
  };

  const handleDeleteResidentAction = () => {
    deleteResident(resident.id);
    setShowDeleteConfirm(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-fadeIn">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-4 sm:p-5 flex items-center justify-between border-b border-slate-800">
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
        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
          <form onSubmit={handleSave} className="space-y-3">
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
            <div className="pt-2 border-t border-slate-200">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 mb-2">
                <GraduationCap className="w-4 h-4 text-emerald-700" />
                <span>Enrolled Students ({resident.students.length})</span>
              </span>

              {/* Add Child */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 mb-2">
                <input
                  type="text"
                  placeholder="New child name..."
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  className="sm:col-span-5 px-2.5 py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                />
                <select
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
                  value={newStudentStartMonth}
                  onChange={(e) => setNewStudentStartMonth(Number(e.target.value))}
                  className="sm:col-span-2 bg-slate-50 border border-slate-300 rounded-lg px-1.5 py-1 text-xs"
                  title="Start Month"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m.slice(0, 3)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddNewStudent}
                  className="sm:col-span-2 px-2.5 py-1 bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer text-center"
                >
                  Add
                </button>
              </div>

              {/* Existing Students List */}
              <div className="space-y-1.5">
                {resident.students.map((student) => {
                  const isStopped =
                    student.stoppedYear !== null && student.stoppedMonthIdx !== null;
                  const isEditingStop = editingStopStudentId === student.id;

                  return (
                    <div
                      key={student.id}
                      className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs flex flex-col gap-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold text-slate-800">{student.name}</div>
                          <div className="text-[11px] text-slate-500">
                            Class: {student.class} • Status:{' '}
                            {isStopped ? (
                              <span className="text-slate-500 font-bold">
                                Stopped ({MONTH_NAMES[student.stoppedMonthIdx ?? 0]} {student.stoppedYear})
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-bold">
                                Studying (Joined {MONTH_NAMES[student.joinedMonthIdx]} {student.joinedYear})
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <select
                            value={student.class}
                            onChange={(e) =>
                              updateStudent(resident.id, student.id, { class: e.target.value })
                            }
                            className="bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[11px]"
                          >
                            {CLASSES_LIST.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => {
                              if (isStopped) {
                                toggleStudentStatus(resident.id, student.id, null, null);
                                setEditingStopStudentId(null);
                              } else {
                                setEditingStopStudentId(isEditingStop ? null : student.id);
                              }
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isStopped
                                ? 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-300'
                                : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            }`}
                          >
                            {isStopped ? 'Reactivate' : isEditingStop ? 'Cancel' : 'Stop'}
                          </button>

                          <button
                            type="button"
                            onClick={() => deleteStudent(resident.id, student.id)}
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Stop Month/Year Selector */}
                      {isEditingStop && (
                        <div className="p-2 bg-slate-50 border border-slate-200 rounded flex items-center justify-between gap-1 text-[11px]">
                          <span className="font-semibold text-slate-900">Stop Date:</span>
                          <div className="flex items-center gap-1">
                            <select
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
                                  Number(studentStopMonth)
                                );
                                setEditingStopStudentId(null);
                              }}
                              className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-[10px]"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Buttons */}
            <div className="pt-3 flex items-center justify-between border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                className="text-xs text-red-600 hover:text-red-800 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Member</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </form>

          {/* Delete Confirm Prompt */}
          {showDeleteConfirm && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-2 animate-fadeIn">
              <div className="flex items-center gap-2 text-red-800 font-bold text-xs">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span>Are you sure you want to delete this record?</span>
              </div>
              <p className="text-xs text-red-700">
                This will delete member #{yearlySerial} ({resident.name}, {resident.permanentId}) and all attached payment history.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDeleteResidentAction}
                  className="px-3 py-1.5 bg-red-600 text-white font-bold rounded-lg text-xs hover:bg-red-700"
                >
                  Yes, Delete Permanently
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
