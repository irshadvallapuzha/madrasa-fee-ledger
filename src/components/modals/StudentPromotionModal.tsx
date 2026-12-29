import React, { useState, useMemo } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { CLASSES_LIST } from '../../types';
import { getStudentsForYear } from '../../utils/feeCalculator';
import {
  GraduationCap,
  X,
  CheckSquare,
  Square,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Filter,
} from 'lucide-react';

interface StudentPromotionModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface StudentPromotionItem {
  residentId: string;
  residentName: string;
  residentPermanentId: string;
  studentId: string;
  studentName: string;
  currentClass: string;
  nextClass: string;
  isClass10: boolean;
  actionType: 'promote' | 'graduate'; // For Class 10: promote to Dars or graduate
}

export const StudentPromotionModal: React.FC<StudentPromotionModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { residents, selectedYear, promoteStudentsClassWise } = useMadrasa();

  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');
  const [selectedStudentKeys, setSelectedStudentKeys] = useState<Set<string>>(new Set());
  const [class10Actions, setClass10Actions] = useState<Record<string, 'promote' | 'graduate'>>({});
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Collect all active students across all residents for the selected year
  const activeStudentsList: StudentPromotionItem[] = useMemo(() => {
    const list: StudentPromotionItem[] = [];

    residents.forEach((res) => {
      getStudentsForYear(res, selectedYear).forEach((std) => {
        if (std.stoppedYear === null) {
          const currentClassIdx = CLASSES_LIST.indexOf(std.class as any);
          let nextClass = std.class;
          const isClass10 = std.class === 'Class 10';

          if (currentClassIdx >= 0 && currentClassIdx < CLASSES_LIST.length - 1) {
            nextClass = CLASSES_LIST[currentClassIdx + 1];
          }

          list.push({
            residentId: res.id,
            residentName: res.name,
            residentPermanentId: res.permanentId,
            studentId: std.id,
            studentName: std.name,
            currentClass: std.class,
            nextClass,
            isClass10,
            actionType: isClass10 ? (class10Actions[std.id] || 'promote') : 'promote',
          });
        }
      });
    });

    return list;
  }, [residents, selectedYear, class10Actions]);

  // Initialize selected keys with all active students on first open
  React.useEffect(() => {
    if (isOpen) {
      const allKeys = new Set(activeStudentsList.map((s) => `${s.residentId}_${s.studentId}`));
      setSelectedStudentKeys(allKeys);
      setSuccessMessage(null);
    }
  }, [isOpen, activeStudentsList.length]);

  // Group active students by current class
  const studentsByClass = useMemo(() => {
    const map: Record<string, StudentPromotionItem[]> = {};
    CLASSES_LIST.forEach((cls) => {
      map[cls] = [];
    });

    activeStudentsList.forEach((std) => {
      if (!map[std.currentClass]) {
        map[std.currentClass] = [];
      }
      map[std.currentClass].push(std);
    });

    return map;
  }, [activeStudentsList]);

  // Toggle individual student
  const toggleStudent = (key: string) => {
    setSelectedStudentKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  // Toggle all students in a specific class
  const toggleClass = (className: string) => {
    const classStudents = studentsByClass[className] || [];
    const classKeys = classStudents.map((s) => `${s.residentId}_${s.studentId}`);
    const allSelected = classKeys.every((k) => selectedStudentKeys.has(k));

    setSelectedStudentKeys((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        classKeys.forEach((k) => next.delete(k));
      } else {
        classKeys.forEach((k) => next.add(k));
      }
      return next;
    });
  };

  // Select all or deselect all
  const selectAll = () => {
    const allKeys = new Set(activeStudentsList.map((s) => `${s.residentId}_${s.studentId}`));
    setSelectedStudentKeys(allKeys);
  };

  const deselectAll = () => {
    setSelectedStudentKeys(new Set());
  };

  // Toggle Class 10 action
  const handleClass10ActionChange = (studentId: string, action: 'promote' | 'graduate') => {
    setClass10Actions((prev) => ({
      ...prev,
      [studentId]: action,
    }));
  };

  const handlePromoteSubmit = () => {
    if (selectedStudentKeys.size === 0) return;

    const promotions = activeStudentsList
      .filter((s) => selectedStudentKeys.has(`${s.residentId}_${s.studentId}`))
      .map((s) => {
        const isClass10Graduate = s.isClass10 && (class10Actions[s.studentId] === 'graduate');
        return {
          residentId: s.residentId,
          studentId: s.studentId,
          targetClass: isClass10Graduate ? 'Graduated' : s.nextClass,
          markCompleted: isClass10Graduate,
        };
      });

    const result = promoteStudentsClassWise(promotions, selectedYear);
    setSuccessMessage(
      `Successfully promoted ${result.count} student(s) to their next standard!`
    );

    setTimeout(() => {
      onClose();
    }, 1200);
  };

  const activeClassesWithStudents = CLASSES_LIST.filter(
    (cls) => (studentsByClass[cls]?.length || 0) > 0
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full flex flex-col max-h-[90vh] overflow-hidden border border-slate-200 animate-fadeIn">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-4 sm:p-5 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-950/40">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
                <span>Annual Student Class Promotion</span>
                <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[11px] px-2 py-0.5 rounded-full font-semibold">
                  Year {selectedYear}
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Select or deselect students class-wise to advance them to the next standard
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Banner */}
        {successMessage && (
          <div className="bg-emerald-600 text-white px-4 py-3 text-xs font-bold flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-5 h-5 text-emerald-200 flex-shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Global Toolbar & Class Filter Pills */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex-shrink-0 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={selectAll}
                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Select All ({activeStudentsList.length})</span>
              </button>
              <button
                type="button"
                onClick={deselectAll}
                className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Deselect All</span>
              </button>
            </div>

            <div className="text-xs font-bold text-slate-700 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm">
              <span className="text-emerald-700">{selectedStudentKeys.size}</span> of{' '}
              <span className="text-slate-900">{activeStudentsList.length}</span> students selected
            </div>
          </div>

          {/* Filter by class horizontal scroll */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
            <span className="text-slate-500 font-bold flex items-center gap-1 text-[11px] mr-1">
              <Filter className="w-3 h-3" />
              <span>Filter:</span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedClassFilter('ALL')}
              className={`px-2.5 py-1 rounded-md font-semibold text-xs transition cursor-pointer ${
                selectedClassFilter === 'ALL'
                  ? 'bg-emerald-800 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              All Classes ({activeStudentsList.length})
            </button>
            {activeClassesWithStudents.map((cls) => {
              const count = studentsByClass[cls]?.length || 0;
              const isSelected = selectedClassFilter === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSelectedClassFilter(cls)}
                  className={`px-2.5 py-1 rounded-md font-semibold text-xs whitespace-nowrap transition cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-800 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {cls} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Content Body: Grouped by Class */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">
          {activeStudentsList.length === 0 ? (
            <div className="p-8 text-center text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
              <GraduationCap className="w-10 h-10 text-slate-400 mx-auto mb-2 opacity-50" />
              <p className="font-semibold text-sm">No active students found to promote.</p>
            </div>
          ) : (
            activeClassesWithStudents
              .filter((cls) => selectedClassFilter === 'ALL' || selectedClassFilter === cls)
              .map((cls) => {
                const students = studentsByClass[cls] || [];
                const classKeys = students.map((s) => `${s.residentId}_${s.studentId}`);
                const allInClassSelected =
                  students.length > 0 && classKeys.every((k) => selectedStudentKeys.has(k));
                const someInClassSelected =
                  classKeys.some((k) => selectedStudentKeys.has(k)) && !allInClassSelected;

                const currentClassIdx = CLASSES_LIST.indexOf(cls as any);
                const nextClassName =
                  currentClassIdx >= 0 && currentClassIdx < CLASSES_LIST.length - 1
                    ? CLASSES_LIST[currentClassIdx + 1]
                    : 'Completed';

                return (
                  <div
                    key={cls}
                    className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm"
                  >
                    {/* Class Header with Select All in Class checkbox */}
                    <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={allInClassSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = someInClassSelected;
                            }}
                            onChange={() => toggleClass(cls)}
                            className="w-4 h-4 rounded text-emerald-700 focus:ring-emerald-500 cursor-pointer"
                          />
                          <span className="font-bold text-slate-900 text-sm">{cls}</span>
                        </label>
                        <span className="text-slate-400">|</span>
                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                          <span>Promote to:</span>
                          <span className="font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                            {nextClassName}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs font-semibold text-slate-500">
                        {students.filter((s) => selectedStudentKeys.has(`${s.residentId}_${s.studentId}`)).length}{' '}
                        of {students.length} selected
                      </div>
                    </div>

                    {/* Students List in this Class */}
                    <div className="divide-y divide-slate-100">
                      {students.map((student) => {
                        const key = `${student.residentId}_${student.studentId}`;
                        const isChecked = selectedStudentKeys.has(key);

                        return (
                          <div
                            key={key}
                            className={`p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition ${
                              isChecked ? 'bg-emerald-50/40' : 'bg-white'
                            }`}
                          >
                            <label className="flex items-center gap-3 cursor-pointer select-none flex-1">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleStudent(key)}
                                className="w-4 h-4 rounded text-emerald-700 focus:ring-emerald-500 cursor-pointer"
                              />
                              <div>
                                <div className="font-bold text-slate-900 text-xs sm:text-sm font-malayalam">
                                  {student.studentName}
                                </div>
                                <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                  <span>Family: {student.residentName}</span>
                                  <span>•</span>
                                  <span className="font-mono font-semibold text-emerald-800">
                                    {student.residentPermanentId}
                                  </span>
                                </div>
                              </div>
                            </label>

                            {/* Class promotion transition preview / Class 10 options */}
                            <div className="flex items-center gap-2 pl-7 sm:pl-0">
                              {student.isClass10 ? (
                                <div className="flex items-center gap-1.5 text-xs">
                                  <span className="text-slate-500 text-[11px]">Action:</span>
                                  <select
                                    aria-label={`Promotion action for ${student.studentName}`}
                                    value={class10Actions[student.studentId] || 'promote'}
                                    onChange={(e) =>
                                      handleClass10ActionChange(
                                        student.studentId,
                                        e.target.value as 'promote' | 'graduate'
                                      )
                                    }
                                    className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                  >
                                    <option value="promote">Advance to Dars</option>
                                    <option value="graduate">Graduate (Completed)</option>
                                  </select>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 text-xs">
                                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-medium">
                                    {student.currentClass}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                                  <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded border border-emerald-200">
                                    {student.nextClass}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
          )}
        </div>

        {/* Modal Footer (Sticky at bottom) */}
        <div className="bg-slate-100 p-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 flex-shrink-0">
          <div className="text-xs text-slate-600 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-blue-600" />
            <span>
              Unchecked students will remain in their current class without advancing.
            </span>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs flex-1 sm:flex-none cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedStudentKeys.size === 0}
              onClick={handlePromoteSubmit}
              className={`px-5 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all flex-1 sm:flex-none cursor-pointer ${
                selectedStudentKeys.size > 0
                  ? 'bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-600 hover:to-teal-600 text-white shadow-emerald-900/20 active:scale-[0.98]'
                  : 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>
                PROMOTE {selectedStudentKeys.size} STUDENT{selectedStudentKeys.size !== 1 ? 'S' : ''}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
