import React, { useState, useEffect } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import {
  X,
  Sparkles,
  Calendar,
  ArrowUp,
  ArrowDown,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';

interface NewYearWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NewYearWizardModal: React.FC<NewYearWizardModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { residents, selectedYear, years, initializeNewYearWithReview, getMemberSerialForYear } =
    useMadrasa();

  const maxYear = years.reduce((max, y) => Math.max(max, y), selectedYear);
  const suggestedNextYear = maxYear + 1;

  const [newYearInput, setNewYearInput] = useState<number>(suggestedNextYear);
  const [promoteStudents, setPromoteStudents] = useState<boolean>(true);
  const [memberSearch, setMemberSearch] = useState<string>('');

  const buildOrderFromResidents = () => {
    return residents
      .slice()
      .sort(
        (a, b) =>
          getMemberSerialForYear(a, selectedYear) -
          getMemberSerialForYear(b, selectedYear)
      )
      .map((r, idx) => {
        const currentSerial = getMemberSerialForYear(r, selectedYear);
        return {
          residentId: r.id,
          name: r.name,
          permanentId: r.permanentId,
          currentSerial,
          newSerial: currentSerial || idx + 1,
        };
      });
  };

  // Initialize member order from current year
  const [memberOrder, setMemberOrder] = useState<
    Array<{ residentId: string; name: string; permanentId: string; currentSerial: number; newSerial: number }>
  >(() => buildOrderFromResidents());

  // Always refresh full live member list and next year when opening the wizard
  useEffect(() => {
    if (!isOpen) return;
    setNewYearInput(maxYear + 1);
    setMemberSearch('');
    setMemberOrder(buildOrderFromResidents());
  }, [isOpen, residents.length, selectedYear, maxYear]);

  if (!isOpen) return null;

  const handleSerialChange = (residentId: string, val: number) => {
    setMemberOrder((prev) =>
      prev.map((m) => (m.residentId === residentId ? { ...m, newSerial: val } : m))
    );
  };

  const moveMember = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= memberOrder.length) return;

    const copy = [...memberOrder];
    const temp = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = temp;

    // Renumber sequentially
    const updated = copy.map((m, idx) => ({ ...m, newSerial: idx + 1 }));
    setMemberOrder(updated);
  };

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newYearInput) return;

    initializeNewYearWithReview({
      newYear: newYearInput,
      memberOrder: memberOrder.map((m) => ({
        residentId: m.residentId,
        newSerial: Number(m.newSerial) || 1,
      })),
      promoteStudents,
    });

    onClose();
    alert(`Year ${newYearInput} initialized successfully with updated member order!`);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[90vh] overflow-hidden border border-slate-200 animate-fadeIn text-xs">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white p-4 flex items-center justify-between flex-shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">New Year Register Setup Wizard</h3>
              <p className="text-xs text-slate-400">
                Review member positions, preserve Permanent IDs, and promote students
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Wizard Form Body */}
        <form onSubmit={handleFinish} className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Permanent ID Safety Notice */}
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-950 flex items-start gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700 flex-shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-bold block">Permanent Family ID Protection:</span>
              <span>
                Even if a member's Serial Number changes from #25 to #26 in {newYearInput} (e.g. due to inserting a new family in between), their historical dues from {selectedYear} and earlier years remain strictly attached to their Permanent ID (e.g. <strong>PF-025</strong>) without any mix-up!
              </span>
            </div>
          </div>

          {/* New Year Input & Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div>
              <label className="font-bold text-slate-700 block mb-1">
                New Calendar Year to Initialize:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  required
                  min="2020"
                  max="2035"
                  value={newYearInput}
                  onChange={(e) => setNewYearInput(Number(e.target.value))}
                  className="w-28 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-bold font-mono text-sm text-emerald-900"
                />
                <span className="text-slate-500 text-[11px]">Next Year</span>
              </div>
            </div>

            <div className="flex items-center">
              <label className="flex items-center gap-2 cursor-pointer text-slate-800 font-semibold">
                <input
                  type="checkbox"
                  checked={promoteStudents}
                  onChange={(e) => setPromoteStudents(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                />
                <div className="leading-tight">
                  <span className="block font-bold">Auto-Promote Students</span>
                  <span className="text-[10px] text-slate-500 font-normal">
                    Promote studying children by 1 standard (e.g. Class 4 → Class 5)
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* Members Ordering List */}
          <div>
            <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
              <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                Member Order for Year {newYearInput} ({memberOrder.length} Members):
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setMemberOrder((prev) =>
                      prev.map((m, idx) => ({ ...m, newSerial: idx + 1 }))
                    )
                  }
                  className="px-2 py-0.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  Renumber 1–{memberOrder.length}
                </button>
                <span className="text-[11px] text-slate-500">
                  Arrows or edit Sl #
                </span>
              </div>
            </div>

            <input
              type="text"
              placeholder="Quick filter list by Name, ID, or Sl #..."
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              className="w-full mb-2 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
            />

            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 border border-slate-200 rounded-xl p-2 bg-slate-50/50">
              {memberOrder
                .map((m, idx) => ({ m, idx }))
                .filter(({ m }) => {
                  if (!memberSearch.trim()) return true;
                  const q = memberSearch.toLowerCase().trim();
                  return (
                    m.name.toLowerCase().includes(q) ||
                    m.permanentId.toLowerCase().includes(q) ||
                    String(m.currentSerial).includes(q) ||
                    String(m.newSerial).includes(q)
                  );
                })
                .map(({ m, idx }) => (
                <div
                  key={m.residentId}
                  className="p-2 bg-white rounded-lg border border-slate-200 flex items-center justify-between text-xs hover:border-emerald-300"
                >
                  <div className="flex items-center gap-2">
                    <div className="flex flex-col gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveMember(idx, 'up')}
                        className="p-0.5 text-slate-400 hover:text-emerald-700 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === memberOrder.length - 1}
                        onClick={() => moveMember(idx, 'down')}
                        className="p-0.5 text-slate-400 hover:text-emerald-700 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-slate-500">
                        ({selectedYear}: #{m.currentSerial})
                      </span>
                      <span className="font-mono text-[10px] bg-slate-100 text-slate-700 px-1 py-0.2 rounded font-semibold">
                        {m.permanentId}
                      </span>
                      <span className="font-bold text-slate-900 font-malayalam text-xs">
                        {m.name}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-emerald-800 font-medium">New Sl #:</span>
                    <input
                      type="number"
                      min="1"
                      value={m.newSerial}
                      onChange={(e) => handleSerialChange(m.residentId, Number(e.target.value))}
                      className="w-14 px-1.5 py-1 bg-emerald-50 border border-emerald-300 rounded font-bold font-mono text-center text-emerald-950 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow"
            >
              Initialize Year {newYearInput}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
