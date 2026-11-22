import React, { useState } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { CLASSES_LIST, MONTH_NAMES, Student, Succession } from '../../types';
import { X, UserPlus, GraduationCap, Plus, Trash2, History } from 'lucide-react';

interface AddResidentModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AddResidentModal: React.FC<AddResidentModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { residents, selectedYear, selectedMonthIdx, addResident } = useMadrasa();

  const maxSerial = residents.reduce((max, r) => Math.max(max, r.serialNumber || 0), 0);
  const nextSerial = maxSerial + 1;

  const [name, setName] = useState('');
  const [englishName, setEnglishName] = useState('');
  const [houseName, setHouseName] = useState('');
  const [phone, setPhone] = useState('');
  const [insertSerial, setInsertSerial] = useState<number>(nextSerial);

  // Succession fields
  const [hasSuccession, setHasSuccession] = useState(false);
  const [predecessorName, setPredecessorName] = useState('');
  const [relation, setRelation] = useState('s/o Late Mustafa');
  const [successionYear, setSuccessionYear] = useState<number>(selectedYear);

  // Student fields
  const [students, setStudents] = useState<Array<Omit<Student, 'id'>>>([]);
  const [studentName, setStudentName] = useState('');
  const [studentClass, setStudentClass] = useState<string>('Class 1');
  const [studentStartMonth, setStudentStartMonth] = useState<number>(selectedMonthIdx);
  const [studentStartYear, setStudentStartYear] = useState<number>(selectedYear);

  if (!isOpen) return null;

  const handleAddStudent = () => {
    if (!studentName.trim()) return;
    setStudents([
      ...students,
      {
        name: studentName.trim(),
        class: studentClass,
        joinedYear: Number(studentStartYear) || selectedYear,
        joinedMonthIdx: Number(studentStartMonth) || 0,
        stoppedYear: null,
        stoppedMonthIdx: null,
      },
    ]);
    setStudentName('');
  };

  const handleRemoveStudent = (index: number) => {
    setStudents(students.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    let succession: Succession | undefined;
    if (hasSuccession && predecessorName.trim()) {
      succession = {
        year: successionYear,
        predecessorName: predecessorName.trim(),
        successorName: name.trim(),
        relation: relation.trim(),
      };
    }

    addResident({
      name: name.trim(),
      englishName: englishName.trim() || undefined,
      houseName: houseName.trim() || undefined,
      phone: phone.trim() || undefined,
      students,
      succession,
      insertAtSerial: insertSerial,
    });

    onClose();
    setName('');
    setEnglishName('');
    setHouseName('');
    setPhone('');
    setStudents([]);
    setHasSuccession(false);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-fadeIn">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-4 sm:p-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base sm:text-lg">Add New Resident Member</h3>
              <p className="text-xs text-slate-400">
                Permanent ID: PF-{String(nextSerial).padStart(3, '0')}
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

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
          {/* Order Placement / Serial Position */}
          <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex items-center justify-between gap-3">
            <div>
              <span className="font-bold text-emerald-950 block">Register Serial Placement:</span>
              <span className="text-[11px] text-emerald-800">
                You can set where this member appears in {selectedYear}'s register order.
              </span>
            </div>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <span className="font-bold text-slate-700">Sl #:</span>
              <input
                type="number"
                min="1"
                value={insertSerial}
                onChange={(e) => setInsertSerial(Number(e.target.value))}
                className="w-16 px-2 py-1 bg-white border border-emerald-300 rounded font-bold font-mono text-center text-emerald-950"
              />
            </div>
          </div>

          {/* Resident Names */}
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">
              Resident Full Name (Malayalam)*:
            </label>
            <input
              type="text"
              required
              placeholder="e.g. അബ്ദുൽ ഖാദർ കെ"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm font-malayalam focus:ring-1 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                English Name:
              </label>
              <input
                type="text"
                placeholder="e.g. Abdul Khader K"
                value={englishName}
                onChange={(e) => setEnglishName(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">
                House Name:
              </label>
              <input
                type="text"
                placeholder="e.g. Kizhakkethil"
                value={houseName}
                onChange={(e) => setHouseName(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Phone Number:</label>
            <input
              type="text"
              placeholder="+91 98..."
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>

          {/* Succession Configuration */}
          <div className="pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={hasSuccession}
                onChange={(e) => setHasSuccession(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <History className="w-3.5 h-3.5 text-blue-600" />
              <span>Inherited Folio / Succession (e.g. Father to Son)</span>
            </label>

            {hasSuccession && (
              <div className="mt-2 p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2 text-xs">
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
                      placeholder="e.g. s/o Late Mustafa"
                      value={relation}
                      onChange={(e) => setRelation(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-blue-900 block mb-0.5">
                      Succession Year:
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

          {/* Enrolled Students */}
          <div className="pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-emerald-700" />
                <span>Enroll Madrasa Students (Optional)</span>
              </span>
              <span className="text-[11px] text-slate-500">
                {students.length} child(ren) added
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 mb-2">
              <input
                type="text"
                placeholder="Child Name..."
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="sm:col-span-5 px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs"
              />
              <select
                value={studentClass}
                onChange={(e) => setStudentClass(e.target.value)}
                className="sm:col-span-3 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
              >
                {CLASSES_LIST.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={studentStartMonth}
                onChange={(e) => setStudentStartMonth(Number(e.target.value))}
                className="sm:col-span-2 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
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
                onClick={handleAddStudent}
                className="sm:col-span-2 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold cursor-pointer text-center"
              >
                Add
              </button>
            </div>

            {/* Added Students List */}
            {students.length > 0 && (
              <div className="space-y-1.5">
                {students.map((std, idx) => (
                  <div
                    key={idx}
                    className="p-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs flex items-center justify-between"
                  >
                    <div>
                      <span className="font-bold text-emerald-950">{std.name}</span>
                      <span className="ml-2 bg-emerald-200 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded font-semibold">
                        {std.class}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveStudent(idx)}
                      className="text-slate-400 hover:text-red-600 p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="pt-3 flex items-center gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="w-1/3 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="w-2/3 py-2.5 bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow-md"
            >
              Save New Member
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
