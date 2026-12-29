import React, { useMemo, useState } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES } from '../types';
import {
  getEnrolledStudentsForYear,
  searchStudentsForYear,
} from '../utils/feeCalculator';
import type { AppWorkspaceView } from './Sidebar';
import {
  Menu,
  ArrowLeft,
  Search,
  X,
  Plus,
  CreditCard,
  GraduationCap,
} from 'lucide-react';

interface HeaderProps {
  activeView: AppWorkspaceView;
  onBackToLedger: () => void;
  onOpenMobileMenu: () => void;
  onOpenDirectPay: () => void;
  onOpenAddResident: () => void;
}

const VIEW_LABELS: Record<AppWorkspaceView, string> = {
  ledger: 'Master Ledger',
  matrix: '12-Month Matrix',
  staff_report: 'Staff Report (SCR)',
  collectors: 'Collectors & Desks',
};

export const Header: React.FC<HeaderProps> = ({
  activeView,
  onBackToLedger,
  onOpenMobileMenu,
  onOpenDirectPay,
  onOpenAddResident,
}) => {
  const {
    years,
    selectedYear,
    setSelectedYear,
    selectedMonthIdx,
    setSelectedMonthIdx,
    residents,
    currentUser,
    selectedResidentId,
    setSelectedResidentId,
    getMemberSerialForYear,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const [globalQuery, setGlobalQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const memberMatches = useMemo(() => {
    const q = globalQuery.toLowerCase().trim();
    if (!q) return [];
    return residents
      .filter((r) => {
        const yrSl = getMemberSerialForYear(r, selectedYear).toString();
        return (
          yrSl.includes(q) ||
          r.serialNumber.toString().includes(q) ||
          r.permanentId.toLowerCase().includes(q) ||
          r.formattedSerial.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          (r.englishName && r.englishName.toLowerCase().includes(q)) ||
          (r.houseName && r.houseName.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const aExact = getMemberSerialForYear(a, selectedYear).toString() === q;
        const bExact = getMemberSerialForYear(b, selectedYear).toString() === q;
        if (aExact && !bExact) return -1;
        if (!aExact && bExact) return 1;
        return getMemberSerialForYear(a, selectedYear) - getMemberSerialForYear(b, selectedYear);
      })
      .slice(0, 15);
  }, [globalQuery, residents, selectedYear, getMemberSerialForYear]);

  const studentMatches = useMemo(
    () =>
      searchStudentsForYear(residents, globalQuery, selectedYear, getMemberSerialForYear).slice(
        0,
        20
      ),
    [globalQuery, residents, selectedYear, getMemberSerialForYear]
  );

  const currentBreadcrumb = selectedResidentId
    ? 'Member Detail Desk'
    : VIEW_LABELS[activeView];

  const handleSelectResident = (residentId: string) => {
    setSelectedResidentId(residentId);
    setGlobalQuery('');
    setIsSearchOpen(false);
  };

  const handleKeyDownSearch = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsSearchOpen(false);
      return;
    }
    if (e.key === 'Enter' && globalQuery.trim()) {
      e.preventDefault();
      if (memberMatches.length > 0) {
        handleSelectResident(memberMatches[0].id);
      } else if (studentMatches.length > 0) {
        handleSelectResident(studentMatches[0].resident.id);
      }
    }
  };

  const renderSearchDropdown = () => {
    if (!isSearchOpen || !globalQuery.trim()) return null;
    return (
      <div className="absolute top-full left-0 right-0 mt-1.5 max-h-80 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-2xl ring-1 ring-slate-900/5 z-50">
        {memberMatches.length === 0 && studentMatches.length === 0 ? (
          <div className="p-4 text-xs text-slate-600 text-center">
            No members or students matched &ldquo;{globalQuery.trim()}&rdquo;
          </div>
        ) : (
          <>
            {memberMatches.length > 0 && (
              <div>
                <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Families / Residents ({memberMatches.length})
                </div>
                {memberMatches.map((r) => {
                  const sl = getMemberSerialForYear(r, selectedYear);
                  const stdCount = getEnrolledStudentsForYear(r, selectedYear).length;
                  return (
                    <button
                      key={`m-${r.id}`}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectResident(r.id)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 tabular-nums">#{sl}</span>
                          <span className="text-[10px] font-mono bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded border border-slate-200">
                            {r.permanentId}
                          </span>
                          <span className="font-semibold text-slate-900 font-malayalam truncate">
                            {r.name}
                          </span>
                        </div>
                        {(r.englishName || r.houseName) && (
                          <div className="text-[11px] text-slate-600 truncate">
                            {[r.englishName, r.houseName].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>
                      <span className="text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded shrink-0">
                        {stdCount > 0 ? `${stdCount} Std` : 'Mahallu'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {studentMatches.length > 0 && (
              <div>
                <div className="px-3 py-1.5 bg-emerald-50 border-b border-emerald-100 text-[10px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Students ({selectedYear})</span>
                </div>
                {studentMatches.map((match) => (
                  <button
                    key={`s-${match.resident.id}-${match.student.id}`}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectResident(match.resident.id)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-emerald-50/70 border-b border-slate-100 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`font-bold font-malayalam ${
                          match.isStopped ? 'line-through text-slate-600' : 'text-slate-900'
                        }`}
                      >
                        {match.student.name}
                      </span>
                      <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.2 rounded font-bold text-[10px]">
                        {match.student.class}
                      </span>
                      {match.isStopped && (
                        <span className="bg-slate-100 text-slate-600 border border-slate-200 px-1.5 py-0.2 rounded text-[9px] font-semibold">
                          Stopped
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-600 truncate mt-0.5 tabular-nums">
                      #{match.yearSerial} · {match.resident.permanentId} · {match.resident.name}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Hamburger (mobile) + Back button (Member Detail) or Breadcrumb */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-1 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>

          {selectedResidentId ? (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onBackToLedger}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 cursor-pointer transition shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Back to Master Ledger</span>
                <span className="sm:hidden">Back</span>
              </button>
              <span className="hidden xl:inline text-sm font-bold text-slate-900 truncate">
                Member Detail Desk
              </span>
            </div>
          ) : (
            <div className="min-w-0 flex items-center gap-1.5 text-sm">
              <span className="hidden xl:inline text-slate-600 font-medium truncate">
                Irshaduswibyan Madrasa
              </span>
              <span className="hidden xl:inline text-slate-400">/</span>
              <h2 className="font-bold text-slate-900 truncate text-sm sm:text-base">
                {currentBreadcrumb}
              </h2>
            </div>
          )}
        </div>

        {/* Right: Unified Global Search + Year/Month + Add Resident + Pay Directly */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
          {/* Desktop / Tablet Unified Global Search */}
          <div className="relative hidden md:block w-56 xl:w-72">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search Serial #, Permanent ID, Resident Name, or Student Name"
              placeholder="Search Sl #, ID, Member or Student..."
              value={globalQuery}
              onFocus={() => setIsSearchOpen(true)}
              onBlur={() => setTimeout(() => setIsSearchOpen(false), 160)}
              onKeyDown={handleKeyDownSearch}
              onChange={(e) => {
                setGlobalQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              className="w-full pl-9 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 transition"
            />
            {globalQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setGlobalQuery('');
                  setIsSearchOpen(false);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            {renderSearchDropdown()}
          </div>

          {/* Year Select */}
          <select
            aria-label="Select Year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="bg-slate-50 border border-slate-200 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer tabular-nums"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          {/* Month Select */}
          <select
            aria-label="Select Month"
            value={selectedMonthIdx}
            onChange={(e) => setSelectedMonthIdx(Number(e.target.value))}
            className="bg-slate-50 border border-slate-200 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
          >
            {MONTH_NAMES.map((mName, idx) => (
              <option key={mName} value={idx}>
                {mName}
              </option>
            ))}
          </select>

          {/* Add Resident (Admin) */}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAddResident}
              className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-xs transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Add Resident</span>
            </button>
          )}

          {/* Primary Emerald Pay Directly CTA */}
          <button
            type="button"
            onClick={onOpenDirectPay}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs transition cursor-pointer whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Pay<span className="hidden sm:inline"> Directly</span>
            </span>
          </button>
        </div>
      </div>

      {/* Compact Mobile Search Bar (< md screens only) */}
      <div className="md:hidden px-4 pb-2.5">
        <div className="relative w-full">
          <Search
            className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search Serial #, Permanent ID, Member Name, or Student Name"
            placeholder="Search Sl #, ID, Member or Student..."
            value={globalQuery}
            onFocus={() => setIsSearchOpen(true)}
            onBlur={() => setTimeout(() => setIsSearchOpen(false), 160)}
            onKeyDown={handleKeyDownSearch}
            onChange={(e) => {
              setGlobalQuery(e.target.value);
              setIsSearchOpen(true);
            }}
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          {globalQuery && (
            <button
              type="button"
              aria-label="Clear mobile search"
              onClick={() => {
                setGlobalQuery('');
                setIsSearchOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          {renderSearchDropdown()}
        </div>
      </div>
    </header>
  );
};
