import React, { useState, useEffect } from 'react';
import { CLASSES_LIST, MONTH_NAMES, Student, StudentPeriod } from '../types';
import { getStudentPeriods } from '../utils/feeCalculator';
import { Check, X } from 'lucide-react';

interface StudentInlineEditorProps {
  student: Student;
  onSave: (updates: Partial<Student>) => void;
  onCancel: () => void;
  onDraftChange?: (updates: Partial<Student>) => void;
}

/**
 * Shared inline editor for Admin to update a student's name, class,
 * join date, and studying/stopped status cleanly without duplicating forms.
 */
export const StudentInlineEditor: React.FC<StudentInlineEditorProps> = ({
  student,
  onSave,
  onCancel,
  onDraftChange,
}) => {
  const [name, setName] = useState(student.name);
  const [studentClass, setStudentClass] = useState(student.class || CLASSES_LIST[0]);
  const [joinedMonthIdx, setJoinedMonthIdx] = useState<number>(student.joinedMonthIdx ?? 0);
  const [joinedYear, setJoinedYear] = useState<number>(student.joinedYear ?? new Date().getFullYear());
  const [isStopped, setIsStopped] = useState<boolean>(
    student.stoppedYear !== null && student.stoppedMonthIdx !== null
  );
  const [stoppedMonthIdx, setStoppedMonthIdx] = useState<number>(
    student.stoppedMonthIdx ?? new Date().getMonth()
  );
  const [stoppedYear, setStoppedYear] = useState<number>(
    student.stoppedYear ?? new Date().getFullYear()
  );
  const [nameError, setNameError] = useState(false);

  const buildUpdates = (
    nextName = name,
    nextClass = studentClass,
    nextJoinedMonth = joinedMonthIdx,
    nextJoinedYear = joinedYear,
    nextStopped = isStopped,
    nextStoppedMonth = stoppedMonthIdx,
    nextStoppedYear = stoppedYear
  ): Partial<Student> => {
    const lastPeriodStopYr = nextStopped ? Number(nextStoppedYear) || student.joinedYear : null;
    const lastPeriodStopMo = nextStopped ? Number(nextStoppedMonth) : null;

    let syncedPeriods: StudentPeriod[] | undefined = student.periods
      ? student.periods.map((p) => ({ ...p }))
      : undefined;

    if (syncedPeriods && syncedPeriods.length > 0) {
      if (syncedPeriods.length === 1) {
        syncedPeriods[0] = {
          joinedYear: Number(nextJoinedYear) || student.joinedYear,
          joinedMonthIdx: Number(nextJoinedMonth),
          stoppedYear: lastPeriodStopYr,
          stoppedMonthIdx: lastPeriodStopMo,
        };
      } else {
        const lastIdx = syncedPeriods.length - 1;
        syncedPeriods[lastIdx] = {
          ...syncedPeriods[lastIdx],
          stoppedYear: lastPeriodStopYr,
          stoppedMonthIdx: lastPeriodStopMo,
        };
      }
    }

    return {
      name: nextName.trim() || student.name,
      class: nextClass,
      joinedMonthIdx: Number(nextJoinedMonth),
      joinedYear: Number(nextJoinedYear) || student.joinedYear,
      stoppedYear: lastPeriodStopYr,
      stoppedMonthIdx: lastPeriodStopMo,
      ...(syncedPeriods ? { periods: syncedPeriods } : {}),
    };
  };

  useEffect(() => {
    if (onDraftChange && name.trim()) {
      onDraftChange(buildUpdates());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, studentClass, joinedMonthIdx, joinedYear, isStopped, stoppedMonthIdx, stoppedYear]);

  const handleSaveClick = () => {
    if (!name.trim()) {
      setNameError(true);
      return;
    }
    onSave(buildUpdates());
  };

  const classOptions: string[] = (CLASSES_LIST as readonly string[]).includes(studentClass)
    ? [...CLASSES_LIST]
    : [studentClass, ...CLASSES_LIST];

  return (
    <div className="p-2.5 bg-white border border-blue-300 rounded-lg text-xs space-y-2 shadow-xs animate-fadeIn">
      <div>
        <label className="text-[10px] font-bold text-slate-700 block mb-0.5">
          Student Full Name (Malayalam / English)*:
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (nameError && e.target.value.trim()) setNameError(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSaveClick();
            }
          }}
          placeholder="Enter student name..."
          className={`w-full px-2.5 py-1.5 bg-slate-50 border rounded-lg text-xs font-malayalam focus:outline-none focus:ring-1 ${
            nameError
              ? 'border-rose-500 focus:ring-rose-500'
              : 'border-slate-300 focus:ring-blue-500'
          }`}
          autoFocus
        />
        {nameError && (
          <span className="text-[10px] text-rose-600 font-semibold mt-0.5 block">
            Please enter the student&apos;s name.
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <div>
          <label className="text-[10px] font-bold text-slate-700 block mb-0.5">Class:</label>
          <select
            value={studentClass}
            onChange={(e) => setStudentClass(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded px-1.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            {classOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold text-slate-700 block mb-0.5">Joined Month:</label>
          <select
            value={joinedMonthIdx}
            onChange={(e) => setJoinedMonthIdx(Number(e.target.value))}
            className="w-full bg-slate-50 border border-slate-300 rounded px-1.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            {MONTH_NAMES.map((m, idx) => (
              <option key={m} value={idx}>
                {m.slice(0, 3)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold text-slate-700 block mb-0.5">Joined Year:</label>
          <input
            type="number"
            min={2015}
            max={2035}
            value={joinedYear}
            onChange={(e) => setJoinedYear(Number(e.target.value))}
            className="w-full bg-slate-50 border border-slate-300 rounded px-2 py-1 text-xs font-mono font-bold focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Status + Stop Date */}
      <div className="pt-1 border-t border-slate-100 space-y-1.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="text-[10px] font-bold text-slate-700">Enrollment Status:</span>
          <div className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setIsStopped(false)}
              className={`px-2 py-0.5 rounded transition cursor-pointer ${
                !isStopped
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Studying
            </button>
            <button
              type="button"
              onClick={() => setIsStopped(true)}
              className={`px-2 py-0.5 rounded transition cursor-pointer ${
                isStopped
                  ? 'bg-rose-700 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Stopped
            </button>
          </div>
        </div>

        {isStopped && (
          <div className="grid grid-cols-2 gap-1.5 bg-slate-50 p-1.5 rounded border border-slate-200">
            <div>
              <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                Stopped Month:
              </label>
              <select
                value={stoppedMonthIdx}
                onChange={(e) => setStoppedMonthIdx(Number(e.target.value))}
                className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-xs"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                Stopped Year:
              </label>
              <input
                type="number"
                min={2015}
                max={2035}
                value={stoppedYear}
                onChange={(e) => setStoppedYear(Number(e.target.value))}
                className="w-full bg-white border border-slate-300 rounded px-2 py-0.5 text-xs font-mono font-bold"
              />
            </div>
          </div>
        )}
      </div>

      {student.periods && student.periods.length > 1 && (
        <div className="p-1.5 bg-blue-50 border border-blue-200 rounded text-[10px] text-blue-900">
          <span className="font-bold block">Study &amp; Rejoin History:</span>
          {getStudentPeriods(student)
            .map(
              (p, i) =>
                `#${i + 1}: ${MONTH_NAMES[p.joinedMonthIdx].slice(0, 3)} ${p.joinedYear}${
                  p.stoppedYear !== null && p.stoppedMonthIdx !== null
                    ? ` -> Stopped ${MONTH_NAMES[p.stoppedMonthIdx].slice(0, 3)} ${p.stoppedYear}`
                    : ' -> Studying'
                }`
            )
            .join(' | ')}
        </div>
      )}

      <div className="flex items-center justify-end gap-1.5 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
        >
          <X className="w-3 h-3" />
          <span>Cancel</span>
        </button>
        <button
          type="button"
          onClick={handleSaveClick}
          className="px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
        >
          <Check className="w-3 h-3" />
          <span>Save Student</span>
        </button>
      </div>
    </div>
  );
};
