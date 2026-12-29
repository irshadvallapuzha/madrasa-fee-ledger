import React from 'react';
import { StudentSearchMatch } from '../utils/feeCalculator';

interface StudentSearchDropdownProps {
  year: number;
  matches: StudentSearchMatch[];
  onSelect: (match: StudentSearchMatch) => void;
  limit?: number;
  className?: string;
}

/**
 * Shared dropdown listing matching students with their name, class badge,
 * stopped status, and parent family folio reference.
 */
export const StudentSearchDropdown: React.FC<StudentSearchDropdownProps> = ({
  year,
  matches,
  onSelect,
  limit = 40,
  className = 'left-0 right-0',
}) => {
  return (
    <div
      className={`absolute top-full ${className} mt-1 max-h-64 overflow-y-auto bg-white border border-emerald-200 rounded-lg shadow-2xl ring-1 ring-slate-900/5 z-50`}
    >
      {matches.length > 0 ? (
        <>
          <div className="px-3 py-1 bg-emerald-50 border-b border-emerald-100 text-[10px] font-bold text-emerald-900 flex items-center justify-between">
            <span>Matching Students ({year})</span>
            <span>{matches.length} found</span>
          </div>
          {matches.slice(0, limit).map((match) => (
            <button
              key={`${match.resident.id}_${match.student.id}`}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(match)}
              className="w-full text-left px-3 py-2 text-xs hover:bg-emerald-50/70 border-b border-slate-100 cursor-pointer transition"
            >
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`font-bold font-malayalam truncate ${
                    match.isStopped ? 'line-through text-slate-600' : 'text-slate-900'
                  }`}
                >
                  {match.student.name}
                </span>
                <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.2 rounded font-bold text-[10px] shrink-0">
                  {match.student.class}
                </span>
                {match.isStopped && (
                  <span className="bg-slate-100 text-slate-700 border border-slate-300 px-1.5 py-0.2 rounded font-semibold text-[9px] shrink-0">
                    Stopped
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-600 truncate mt-0.5">
                #{match.yearSerial} • {match.resident.permanentId} • {match.resident.name}
              </div>
            </button>
          ))}
        </>
      ) : (
        <div className="p-3 text-xs text-slate-600 text-center">No matching students</div>
      )}
    </div>
  );
};
