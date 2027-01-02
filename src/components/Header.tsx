import React, { useMemo, useState, useEffect } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { LedgerEntry, MONTH_NAMES, MONTH_SHORT_NAMES } from '../types';
import type { ReceiptData } from './modals/ReceiptModal';
import {
  formatCurrency,
  getEnrolledStudentsForYear,
  getEntryYearBreakdown,
  getReconciledLedgerEntries,
  searchLedgerReceipts,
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
  SlidersHorizontal,
  Calendar,
  Receipt,
  UserCheck,
  LogOut,
} from 'lucide-react';

interface HeaderProps {
  activeView: AppWorkspaceView;
  tierFilter: 'ALL' | 'STUDENT' | 'MAHALLU';
  onChangeTierFilter: (tier: 'ALL' | 'STUDENT' | 'MAHALLU') => void;
  onBackToLedger: () => void;
  onOpenMobileMenu: () => void;
  onOpenDirectPay: () => void;
  onOpenAddResident: () => void;
  onOpenProfile: () => void;
  onOpenDateLookup: () => void;
  onOpenReceipt: (data: ReceiptData) => void;
}

const VIEW_LABELS: Record<AppWorkspaceView, string> = {
  ledger: 'Master Ledger',
  matrix: '12-Month Matrix',
  staff_report: 'Staff Report (SCR)',
  collectors: 'Collectors & Desks',
};

export const Header: React.FC<HeaderProps> = ({
  activeView,
  tierFilter,
  onChangeTierFilter,
  onBackToLedger,
  onOpenMobileMenu,
  onOpenDirectPay,
  onOpenAddResident,
  onOpenProfile,
  onOpenDateLookup,
  onOpenReceipt,
}) => {
  const {
    years,
    selectedYear,
    setSelectedYear,
    selectedMonthIdx,
    setSelectedMonthIdx,
    residents,
    ledgerEntries,
    currentUser,
    institutionProfile,
    selectedResidentId,
    setSelectedResidentId,
    getMemberSerialForYear,
    logout,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const [globalQuery, setGlobalQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [isMobileProfileMenuOpen, setIsMobileProfileMenuOpen] = useState(false);

  useEffect(() => {
    if (!isMobileProfileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        e.target instanceof Element &&
        !e.target.closest('[data-mobile-profile-menu]')
      ) {
        setIsMobileProfileMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isMobileProfileMenuOpen]);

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

  const reconciledReceipts = useMemo(
    () => getReconciledLedgerEntries(ledgerEntries, residents, getMemberSerialForYear),
    [ledgerEntries, residents, getMemberSerialForYear]
  );

  const receiptMatches = useMemo(() => {
    const q = globalQuery.trim();
    if (!q) return [];
    const cleanNum = q.replace(/^#/, '');
    const filtered = reconciledReceipts.filter((entry) => {
      const rNo = (entry.receiptNo || '').toLowerCase();
      const book = (entry.receiptBook || '').toLowerCase();
      return (
        rNo.includes(cleanNum.toLowerCase()) ||
        `${book}/#${rNo}`.includes(q.toLowerCase()) ||
        `${book} ${rNo}`.includes(q.toLowerCase())
      );
    });
    return searchLedgerReceipts(filtered, q).slice(0, 12);
  }, [globalQuery, reconciledReceipts]);

  const residentById = useMemo(() => {
    const map = new Map<string, typeof residents[number]>();
    residents.forEach((r) => map.set(r.id, r));
    return map;
  }, [residents]);

  const currentBreadcrumb = selectedResidentId
    ? 'Member Detail Desk'
    : VIEW_LABELS[activeView];

  const userInitials = useMemo(() => {
    if (isAdmin) return 'AD';
    const raw = (currentUser.name || currentUser.username || 'US').trim().toUpperCase();
    return raw.replace(/[^A-Z]/g, '').slice(0, 2) || 'US';
  }, [isAdmin, currentUser]);

  const handleSelectResident = (residentId: string) => {
    setSelectedResidentId(residentId);
    setGlobalQuery('');
    setIsSearchOpen(false);
  };

  const handleSelectReceipt = (entry: LedgerEntry) => {
    const resident = residentById.get(entry.residentId);
    setGlobalQuery('');
    setIsSearchOpen(false);
    setSelectedResidentId(entry.residentId);
    onOpenReceipt({
      receiptNo: entry.receiptNo || 'N/A',
      receiptBook: entry.receiptBook || 'Book',
      collector: entry.collectorUsthad || 'Collector',
      residentName: resident?.name || entry.residentName,
      folio: `${entry.year || selectedYear}/#${entry.slNo || resident?.serialNumber || ''} (${entry.permanentId || resident?.permanentId || ''})`,
      monthsSpan: entry.monthsCovered || entry.collectionMonth,
      amount: entry.amount,
      date: entry.date,
      paymentMode: entry.paymentMode,
      refNo: entry.refNo,
      residentId: entry.residentId,
      residentPhone: resident?.phone,
      permanentId: entry.permanentId || resident?.permanentId,
    });
  };

  const handleKeyDownSearch = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsSearchOpen(false);
      return;
    }
    if (e.key === 'Enter' && globalQuery.trim()) {
      e.preventDefault();
      if (receiptMatches.length > 0 && /^#?\d+$/.test(globalQuery.trim())) {
        if (
          memberMatches.length > 0 &&
          getMemberSerialForYear(memberMatches[0], selectedYear).toString() ===
            globalQuery.trim().replace(/^#/, '')
        ) {
          handleSelectResident(memberMatches[0].id);
        } else {
          handleSelectReceipt(receiptMatches[0]);
        }
      } else if (memberMatches.length > 0) {
        handleSelectResident(memberMatches[0].id);
      } else if (studentMatches.length > 0) {
        handleSelectResident(studentMatches[0].resident.id);
      } else if (receiptMatches.length > 0) {
        handleSelectReceipt(receiptMatches[0]);
      }
    }
  };

  const renderSearchDropdown = () => {
    if (!isSearchOpen || !globalQuery.trim()) return null;
    return (
      <div className="absolute top-full left-0 right-0 mt-1.5 max-h-80 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-2xl ring-1 ring-slate-900/5 z-50">
        {memberMatches.length === 0 && studentMatches.length === 0 && receiptMatches.length === 0 ? (
          <div className="p-4 text-xs text-slate-600 text-center">
            No members, students, or receipts matched &ldquo;{globalQuery.trim()}&rdquo;
          </div>
        ) : (
          <>
            {receiptMatches.length > 0 && (
              <div>
                <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-100 text-[10px] font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1">
                  <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Receipts ({receiptMatches.length})</span>
                </div>
                {receiptMatches.map((entry) => {
                  const res = residentById.get(entry.residentId);
                  const split = getEntryYearBreakdown(entry, res);
                  return (
                    <button
                      key={`rcpt-${entry.id}`}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleSelectReceipt(entry)}
                      className="w-full min-h-[44px] text-left px-3 py-2 text-xs hover:bg-amber-50/70 border-b border-slate-100 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded tabular-nums">
                            {entry.receiptBook} / #{entry.receiptNo}
                          </span>
                          {(entry.paymentMode === 'UPI' || entry.refNo) && (
                            <span className="font-mono font-bold text-[10px] text-teal-800 bg-teal-50 border border-teal-200 px-1.5 py-0.2 rounded">
                              {entry.paymentMode || 'UPI'}{entry.refNo ? ` · Ref: ${entry.refNo}` : ''}
                            </span>
                          )}
                          <span className="font-bold text-slate-900 font-malayalam truncate">
                            #{entry.slNo} {entry.residentName}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-600 truncate mt-0.5 tabular-nums">
                          {entry.monthsCovered} · {entry.collectorUsthad} · {entry.date}
                          {split.isCrossYear &&
                            ` (${split.byYear.map((b) => `${b.year}: ₹${b.amount}`).join(', ')})`}
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-emerald-700 tabular-nums shrink-0">
                        {formatCurrency(entry.amount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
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
                      className="w-full min-h-[44px] text-left px-3 py-2 text-xs hover:bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2 cursor-pointer"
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
                    className="w-full min-h-[44px] text-left px-3 py-2 text-xs hover:bg-emerald-50/70 border-b border-slate-100 cursor-pointer"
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
    <header className="sticky top-0 z-30 print:hidden">
      {/* MOBILE COMPACT DEEP EMERALD TOP BAR (< 1024px) */}
      <div className="lg:hidden bg-[#063B27] text-white h-14 px-2.5 flex items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-1.5 min-w-0">
          {selectedResidentId ? (
            <button
              type="button"
              onClick={onBackToLedger}
              aria-label="Back to Master Ledger"
              className="min-w-[44px] min-h-[44px] -ml-1 px-2 inline-flex items-center justify-center gap-1 rounded-xl text-white hover:bg-white/10 cursor-pointer shrink-0 text-xs font-bold"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              <span className="sr-only">Back</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="min-w-[44px] min-h-[44px] -ml-1 inline-flex items-center justify-center rounded-xl text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          )}

          <div className="w-8 h-8 rounded-full bg-emerald-950/90 ring-1 ring-emerald-400/50 overflow-hidden shrink-0">
            <img
              src={institutionProfile.logoUrl || './icon-160.webp?v=4'}
              alt={institutionProfile.institutionName}
              width={32}
              height={32}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="min-w-0">
            <div className="font-bold text-[11px] tracking-tight text-white truncate uppercase leading-tight">
              {selectedResidentId ? 'Member Detail Desk' : 'IRSHADUSWIBYAN MADRASA'}
            </div>
            <div className="text-[10px] text-emerald-200 font-medium truncate leading-tight">
              Reg No: {institutionProfile.regNo || '3774'} · {VIEW_LABELS[activeView]}
            </div>
          </div>
        </div>

        {/* Right: Compact Year · Month Pill + User Avatar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex items-center bg-emerald-950/75 border border-emerald-400/35 rounded-full px-2 min-h-[36px] text-[11px] font-bold text-white tabular-nums">
            <select
              aria-label="Select Year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent text-white font-bold focus:outline-none cursor-pointer pr-0.5 tabular-nums"
            >
              {years.map((y) => (
                <option key={y} value={y} className="text-slate-900 bg-white">
                  {y}
                </option>
              ))}
            </select>
            <span className="text-emerald-300 px-0.5" aria-hidden="true">·</span>
            <select
              aria-label="Select Month"
              value={selectedMonthIdx}
              onChange={(e) => setSelectedMonthIdx(Number(e.target.value))}
              className="bg-transparent text-emerald-200 font-bold focus:outline-none cursor-pointer pl-0.5"
            >
              {MONTH_SHORT_NAMES.map((mShort, idx) => (
                <option key={mShort} value={idx} className="text-slate-900 bg-white">
                  {mShort}
                </option>
              ))}
            </select>
          </div>

          <div data-mobile-profile-menu className="relative">
            <button
              type="button"
              onClick={() => setIsMobileProfileMenuOpen((v) => !v)}
              aria-label="Open profile and sign out menu"
              aria-haspopup="menu"
              aria-expanded={isMobileProfileMenuOpen}
              className="w-9 h-9 rounded-full bg-emerald-700 ring-1 ring-emerald-300/60 text-white text-[11px] font-extrabold flex items-center justify-center overflow-hidden cursor-pointer shrink-0"
            >
              {currentUser.photoUrl ? (
                <img
                  src={currentUser.photoUrl}
                  alt={currentUser.name}
                  width={36}
                  height={36}
                  className="w-full h-full object-cover"
                />
              ) : (
                userInitials
              )}
            </button>

            {isMobileProfileMenuOpen && (
              <div
                role="menu"
                aria-label="Profile options"
                className="absolute right-0 top-full mt-2 w-44 bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 p-1.5 space-y-1 z-50 animate-fadeIn"
              >
                <div className="px-2.5 py-1.5 border-b border-slate-100">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-600 truncate">
                    {isAdmin ? 'Super Admin' : 'Collector Desk'}
                  </div>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMobileProfileMenuOpen(false);
                    onOpenProfile();
                  }}
                  className="w-full min-h-[44px] flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-bold text-slate-800 hover:bg-emerald-50 hover:text-emerald-800 cursor-pointer transition text-left"
                >
                  <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>Profile</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMobileProfileMenuOpen(false);
                    logout();
                  }}
                  className="w-full min-h-[44px] flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-bold text-rose-700 hover:bg-rose-50 hover:text-rose-800 cursor-pointer transition text-left"
                >
                  <LogOut className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MOBILE SEARCH BAR + QUICK FILTER POPOVER (< 1024px) */}
      <div className="lg:hidden bg-white border-b border-slate-200 px-3 py-2.5">
        <div className="flex items-center gap-2 relative">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search Serial #, Permanent ID, Member Name, Student Name, Receipt #, or Ref #"
              placeholder="Search Sl #, ID, Name, Receipt #, Ref #..."
              value={globalQuery}
              onFocus={() => setIsSearchOpen(true)}
              onBlur={() => setTimeout(() => setIsSearchOpen(false), 160)}
              onKeyDown={handleKeyDownSearch}
              onChange={(e) => {
                setGlobalQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              className="w-full min-h-[44px] pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {globalQuery && (
              <button
                type="button"
                aria-label="Clear mobile search"
                onClick={() => {
                  setGlobalQuery('');
                  setIsSearchOpen(false);
                }}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}

            {renderSearchDropdown()}
          </div>

          <button
            type="button"
            aria-label="Toggle category and date filters"
            aria-expanded={isMobileFilterOpen}
            onClick={() => setIsMobileFilterOpen((prev) => !prev)}
            className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center shrink-0 transition cursor-pointer ${
              isMobileFilterOpen || tierFilter !== 'ALL'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mobile Quick Filter Dropdown Sheet */}
        {isMobileFilterOpen && (
          <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap text-xs animate-fadeIn">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-600">Tier:</span>
              {(['ALL', 'STUDENT', 'MAHALLU'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => {
                    onChangeTierFilter(tier);
                    setIsMobileFilterOpen(false);
                  }}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg font-bold border transition cursor-pointer ${
                    tierFilter === tier
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {tier === 'ALL' ? 'All' : tier === 'STUDENT' ? 'Madrasa' : 'Mahallu'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setIsMobileFilterOpen(false);
                onOpenDateLookup();
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>By Date</span>
            </button>
          </div>
        )}
      </div>

      {/* DESKTOP SLIM STICKY TOP BAR (1024px+) */}
      <div className="hidden lg:flex bg-white border-b border-slate-200 h-16 px-6 items-center justify-between gap-3">
        {/* Left: Back button (Member Detail) or Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          {selectedResidentId ? (
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onBackToLedger}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 cursor-pointer transition shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to Master Ledger</span>
              </button>
              <span className="hidden xl:inline text-sm font-bold text-slate-900 truncate">
                Member Detail Desk
              </span>
            </div>
          ) : (
            <div className="min-w-0 flex items-center gap-1.5 text-sm">
              <span className="text-slate-600 font-medium truncate">
                Irshaduswibyan Madrasa
              </span>
              <span className="text-slate-400">/</span>
              <h2 className="font-bold text-slate-900 truncate text-base">
                {currentBreadcrumb}
              </h2>
            </div>
          )}
        </div>

        {/* Right: Single Global Search + Year/Month + Add Resident + Pay Directly */}
        <div className="flex items-center gap-2.5 flex-shrink-0">
          <div className="relative w-60 xl:w-72">
            <Search
              className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search Serial #, Permanent ID, Resident Name, Student Name, Receipt #, or Ref #"
              placeholder="Search Sl #, ID, Name, Receipt #, Ref #..."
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

          <select
            aria-label="Select Year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer tabular-nums"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Select Month"
            value={selectedMonthIdx}
            onChange={(e) => setSelectedMonthIdx(Number(e.target.value))}
            className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
          >
            {MONTH_NAMES.map((mName, idx) => (
              <option key={mName} value={idx}>
                {mName}
              </option>
            ))}
          </select>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAddResident}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-xs transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Add Resident</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenDirectPay}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs transition cursor-pointer whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pay Directly</span>
          </button>
        </div>
      </div>
    </header>
  );
};
