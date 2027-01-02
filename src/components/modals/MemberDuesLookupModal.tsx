import React, { useEffect, useMemo, useState } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import { MONTH_SHORT_NAMES, Resident } from '../../types';
import {
  calculateAllYearsBalance,
  calculateYearlySummary,
  formatCurrency,
  getLiveCollectorBook,
  normalizeLookupText,
} from '../../utils/feeCalculator';
import { UpiQrCard } from '../UpiQrCard';
import {
  X,
  Search,
  Calculator,
  Calendar,
  BookOpen,
  Share2,
  ArrowRight,
  CheckCircle2,
  QrCode,
  Phone,
  Home,
} from 'lucide-react';

interface MemberDuesLookupModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialResidentId?: string | null;
  initialYearFilter?: number | 'ALL';
}

export const MemberDuesLookupModal: React.FC<MemberDuesLookupModalProps> = ({
  isOpen,
  onClose,
  initialResidentId = null,
  initialYearFilter,
}) => {
  const {
    residents,
    years,
    feeRules,
    selectedYear,
    setSelectedYear,
    setSelectedResidentId,
    getMemberSerialForYear,
    collectors,
    currentUser,
    institutionProfile,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const sortedYears = useMemo(() => [...years].sort((a, b) => a - b), [years]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(initialResidentId);
  const [yearFilter, setYearFilter] = useState<string>(() =>
    initialYearFilter !== undefined ? String(initialYearFilter) : String(selectedYear)
  );
  const [showUpiQr, setShowUpiQr] = useState(false);
  const [selectedCollectorId, setSelectedCollectorId] = useState<string>(() => {
    if (currentUser.collectorId) return currentUser.collectorId;
    return collectors[0]?.id || '';
  });

  useEffect(() => {
    if (!isOpen) return;
    setYearFilter(
      initialYearFilter !== undefined ? String(initialYearFilter) : String(selectedYear)
    );
    if (initialResidentId) {
      setSelectedMemberId(initialResidentId);
      setSearchQuery('');
    } else {
      setSelectedMemberId(null);
    }
    setShowUpiQr(false);
  }, [isOpen, initialResidentId, initialYearFilter, selectedYear]);

  useEffect(() => {
    if (!selectedCollectorId && collectors.length > 0) {
      setSelectedCollectorId(currentUser.collectorId || collectors[0].id);
    }
  }, [collectors, currentUser.collectorId, selectedCollectorId]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [] as Resident[];
    const lower = q.toLowerCase();
    const norm = normalizeLookupText(q);
    const numeric = /^\d+$/.test(q) ? Number(q) : null;

    const scored: { resident: Resident; score: number }[] = [];
    residents.forEach((r) => {
      const sl = getMemberSerialForYear(r, selectedYear);
      let score = 0;

      if (numeric !== null && (sl === numeric || r.serialNumber === numeric)) {
        score = 100;
      } else if (r.permanentId.toLowerCase() === lower) {
        score = 98;
      } else if (r.permanentId.toLowerCase().includes(lower)) {
        score = 80;
      } else if (
        r.name.toLowerCase().includes(lower) ||
        normalizeLookupText(r.name).includes(norm)
      ) {
        score = 75;
      } else if (
        (r.englishName && normalizeLookupText(r.englishName).includes(norm)) ||
        (r.houseName && normalizeLookupText(r.houseName).includes(norm)) ||
        (r.oldLedgerName && normalizeLookupText(r.oldLedgerName).includes(norm))
      ) {
        score = 65;
      } else if (
        (r.phone && r.phone.includes(q)) ||
        (r.oldLedgerPageNo && r.oldLedgerPageNo.toLowerCase() === lower)
      ) {
        score = 60;
      }

      if (score > 0) {
        scored.push({ resident: r, score });
      }
    });

    return scored
      .sort((a, b) => b.score - a.score || getMemberSerialForYear(a.resident, selectedYear) - getMemberSerialForYear(b.resident, selectedYear))
      .slice(0, 8)
      .map((item) => item.resident);
  }, [searchQuery, residents, selectedYear, getMemberSerialForYear]);

  // Resolve exact member either manually picked or clear single/numeric match
  const matchedResident = useMemo(() => {
    if (selectedMemberId) {
      return residents.find((r) => r.id === selectedMemberId) || null;
    }
    const q = searchQuery.trim();
    if (!q) return null;
    const numeric = /^\d+$/.test(q) ? Number(q) : null;
    if (numeric !== null) {
      const exactSl = residents.find(
        (r) => getMemberSerialForYear(r, selectedYear) === numeric || r.serialNumber === numeric
      );
      if (exactSl) return exactSl;
    }
    const exactPerm = residents.find((r) => r.permanentId.toLowerCase() === q.toLowerCase());
    if (exactPerm) return exactPerm;
    if (searchMatches.length === 1) return searchMatches[0];
    return null;
  }, [selectedMemberId, residents, searchQuery, selectedYear, getMemberSerialForYear, searchMatches]);

  const numericYearChoice = yearFilter === 'ALL' ? null : Number(yearFilter);

  const singleYearSummary = useMemo(() => {
    if (!matchedResident || numericYearChoice === null || Number.isNaN(numericYearChoice)) {
      return null;
    }
    return calculateYearlySummary(matchedResident, numericYearChoice, feeRules);
  }, [matchedResident, numericYearChoice, feeRules]);

  const allYearsBalance = useMemo(() => {
    if (!matchedResident || yearFilter !== 'ALL') return null;
    return calculateAllYearsBalance(matchedResident, sortedYears, feeRules);
  }, [matchedResident, yearFilter, sortedYears, feeRules]);

  const activeCollector = useMemo(() => {
    if (!isAdmin && currentUser.collectorId) {
      return collectors.find((c) => c.id === currentUser.collectorId) || collectors[0] || null;
    }
    return collectors.find((c) => c.id === selectedCollectorId) || collectors[0] || null;
  }, [isAdmin, currentUser.collectorId, collectors, selectedCollectorId]);

  if (!isOpen) return null;

  const activeDueTotal =
    yearFilter === 'ALL'
      ? allYearsBalance?.totalAllYearsPending || 0
      : singleYearSummary?.totalDue || 0;

  const displaySerial = matchedResident
    ? getMemberSerialForYear(
        matchedResident,
        numericYearChoice !== null && !Number.isNaN(numericYearChoice)
          ? numericYearChoice
          : selectedYear
      )
    : 0;

  const pre2025Arrears = matchedResident
    ? Math.max(0, Number(matchedResident.openingArrears) || 0)
    : 0;

  const hasOldLedgerRef = Boolean(
    matchedResident &&
      (matchedResident.oldLedgerName?.trim() ||
        matchedResident.oldLedgerPageNo?.trim() ||
        matchedResident.oldLedgerOrderNo?.trim())
  );

  const handleOpenMemberDesk = (targetYr?: number) => {
    if (!matchedResident) return;
    if (targetYr && sortedYears.includes(targetYr)) {
      setSelectedYear(targetYr);
    } else if (numericYearChoice !== null && sortedYears.includes(numericYearChoice)) {
      setSelectedYear(numericYearChoice);
    }
    setSelectedResidentId(matchedResident.id);
    onClose();
  };

  const handleShareWhatsApp = () => {
    if (!matchedResident) return;
    const bookText = getLiveCollectorBook(collectors, currentUser);
    const lines: string[] = [
      `*${institutionProfile.institutionName}*`,
      `Member: *${matchedResident.name}* (#${displaySerial} · ${matchedResident.permanentId})`,
      matchedResident.houseName ? `House: ${matchedResident.houseName}` : '',
      '',
    ].filter((x) => x !== undefined);

    if (yearFilter === 'ALL' && allYearsBalance) {
      lines.push(`*ALL-YEARS DUES STATEMENT*`);
      if (pre2025Arrears > 0 || hasOldLedgerRef) {
        const refParts = [
          matchedResident.oldLedgerName && `Name: ${matchedResident.oldLedgerName}`,
          matchedResident.oldLedgerPageNo && `Page: ${matchedResident.oldLedgerPageNo}`,
          matchedResident.oldLedgerOrderNo && `Order: ${matchedResident.oldLedgerOrderNo}`,
        ]
          .filter(Boolean)
          .join(', ');
        lines.push(
          `• Until 2025 Old Ledger: *₹${pre2025Arrears}*${refParts ? ` (${refParts})` : ''}`
        );
      }
      sortedYears
        .map((yr) => allYearsBalance.yearSummaries[yr])
        .filter(Boolean)
        .forEach((b) => {
          if (b.totalDue > 0) {
            const unpaidMos = b.months
              .filter((m) => !m.paid && m.expectedFee > 0)
              .map((m) => MONTH_SHORT_NAMES[m.monthIdx])
              .join(', ');
            lines.push(`• Year ${b.year}: *₹${b.totalDue}* (${unpaidMos})`);
          } else {
            lines.push(`• Year ${b.year}: Paid / Settled ✓`);
          }
        });
      lines.push('');
      lines.push(`*Total Payable Balance: ${formatCurrency(allYearsBalance.totalAllYearsPending)}*`);
    } else if (singleYearSummary && numericYearChoice !== null) {
      const unpaidMos = singleYearSummary.months
        .filter((m) => !m.paid && m.expectedFee > 0)
        .map((m) => `${MONTH_SHORT_NAMES[m.monthIdx]} (₹${m.dueAmount})`)
        .join(', ');
      lines.push(`*YEAR ${numericYearChoice} DUES STATEMENT*`);
      lines.push(`• Expected: ${formatCurrency(singleYearSummary.totalExpected)}`);
      lines.push(`• Paid: ${formatCurrency(singleYearSummary.totalPaid)} (${singleYearSummary.paidMonthsCount}/12 mos)`);
      lines.push(`• *Balance Due: ${formatCurrency(singleYearSummary.totalDue)}*`);
      if (unpaidMos) {
        lines.push(`• Pending Months: ${unpaidMos}`);
      }
    }

    lines.push('', `Collector: ${currentUser.name} (${bookText})`);
    const cleanText = lines.filter((line, idx) => !(line === '' && lines[idx - 1] === '')).join('\n');
    const url = `https://wa.me/?text=${encodeURIComponent(cleanText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[92dvh] overflow-hidden border border-slate-200 animate-fadeIn">
        {/* Header */}
        <div className="bg-[#063B27] text-white px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between shrink-0 border-b border-emerald-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-700/80 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Calculator className="w-5 h-5 text-emerald-100" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base sm:text-lg leading-tight">
                Get Dues Inquiry
              </h3>
              <p className="text-[11px] text-emerald-200 truncate">
                Check balance separately by Year or select All Years (with Until-2025 Old Ledger)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dues lookup dialog"
            className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 transition cursor-pointer flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
          {/* Search + Year/All Selector Controls (Labels Stacked Above Inputs for Mobile) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label
                htmlFor="dues-member-search"
                className="text-xs font-bold text-slate-700 block mb-1"
              >
                Search Member (Sl #, PF-ID, Name, or Old Ledger)
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="dues-member-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSelectedMemberId(null);
                  }}
                  placeholder="Enter Sl # (e.g. 57), PF-057, or Name..."
                  className="w-full min-h-[44px] pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
                />
                {(searchQuery || selectedMemberId) && (
                  <button
                    type="button"
                    aria-label="Clear member selection"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedMemberId(null);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="dues-year-select"
                className="text-xs font-bold text-slate-700 block mb-1"
              >
                Year / All Dues Filter
              </label>
              <select
                id="dues-year-select"
                aria-label="Filter dues by year or all years"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
              >
                {sortedYears.map((y) => (
                  <option key={y} value={String(y)}>
                    Year {y} Only
                  </option>
                ))}
                <option value="ALL">All Years + Until 2025</option>
              </select>
            </div>
          </div>

          {/* Quick Year Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {sortedYears.map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setYearFilter(String(y))}
                className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer tabular-nums ${
                  yearFilter === String(y)
                    ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {y}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setYearFilter('ALL')}
              className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                yearFilter === 'ALL'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              All Years
            </button>
          </div>

          {/* Clickable Suggestions when typing without locked selection */}
          {searchQuery.trim() && !selectedMemberId && searchMatches.length > 0 && (
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/70 max-h-48 overflow-y-auto">
              {searchMatches.map((r) => {
                const sl = getMemberSerialForYear(r, selectedYear);
                const isSelected = matchedResident?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setSelectedMemberId(r.id)}
                    className={`w-full min-h-[44px] px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition cursor-pointer ${
                      isSelected ? 'bg-emerald-50 font-bold' : 'hover:bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 tabular-nums mr-1.5">#{sl}</span>
                      <span className="font-mono text-[11px] bg-white border border-slate-200 px-1.5 py-0.2 rounded text-slate-700 mr-1.5">
                        {r.permanentId}
                      </span>
                      <span className="font-malayalam font-semibold text-slate-900">
                        {r.name}
                      </span>
                      {r.houseName && (
                        <span className="text-slate-600 ml-1.5">({r.houseName})</span>
                      )}
                    </div>
                    {Number(r.openingArrears || 0) > 0 && (
                      <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full shrink-0 tabular-nums">
                        Pre-2025: {formatCurrency(Number(r.openingArrears))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Empty / Prompt State */}
          {!matchedResident && (
            <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl text-slate-600 space-y-2">
              <Search className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
              <div className="text-sm font-bold text-slate-800">
                {searchQuery.trim()
                  ? 'Select a member from suggestions above or refine your search'
                  : 'Enter a Serial #, Permanent ID (PF-xxx), or Member Name'}
              </div>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Choose a single year (such as {selectedYear}) to check only that year&apos;s dues, or select <strong>All Years</strong> to combine active years with Pre-2025 Old Ledger dues.
              </p>
            </div>
          )}

          {/* Matched Member Result */}
          {matchedResident && (
            <div className="space-y-4">
              {/* Selected Member Identity Banner */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-xs font-bold tabular-nums">
                      #{displaySerial}
                    </span>
                    <span className="text-xs font-mono font-semibold bg-white border border-slate-200 px-2 py-0.5 rounded-md text-slate-700">
                      {matchedResident.permanentId}
                    </span>
                    <h4 className="text-base font-extrabold text-slate-900 font-malayalam">
                      {matchedResident.name}
                    </h4>
                  </div>
                  <div className="mt-1 flex items-center gap-3 flex-wrap text-xs text-slate-600">
                    {matchedResident.houseName && (
                      <span className="inline-flex items-center gap-1">
                        <Home className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span>{matchedResident.houseName}</span>
                      </span>
                    )}
                    {matchedResident.phone && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        <span>{matchedResident.phone}</span>
                      </span>
                    )}
                  </div>
                </div>
                <div className="sm:text-right shrink-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    {yearFilter === 'ALL' ? 'Grand Total Due' : `${numericYearChoice} Balance Due`}
                  </div>
                  <div
                    className={`text-2xl font-extrabold tabular-nums ${
                      activeDueTotal > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(activeDueTotal)}
                  </div>
                </div>
              </div>

              {/* VIEW A: SINGLE YEAR SEPARATE SUMMARY */}
              {yearFilter !== 'ALL' && singleYearSummary && numericYearChoice !== null && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="bg-white border border-slate-200 rounded-xl p-3">
                      <div className="text-[11px] font-bold text-slate-600 uppercase">
                        {numericYearChoice} Expected
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {formatCurrency(singleYearSummary.totalExpected)}
                      </div>
                    </div>
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
                      <div className="text-[11px] font-bold text-emerald-800 uppercase">
                        {numericYearChoice} Paid
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-emerald-800 tabular-nums mt-0.5">
                        {formatCurrency(singleYearSummary.totalPaid)}
                      </div>
                      <div className="text-[10px] text-emerald-700 font-semibold tabular-nums">
                        {singleYearSummary.paidMonthsCount}/12 months
                      </div>
                    </div>
                    <div
                      className={`border rounded-xl p-3 ${
                        singleYearSummary.totalDue > 0
                          ? 'bg-rose-50/70 border-rose-200'
                          : 'bg-emerald-50/70 border-emerald-200'
                      }`}
                    >
                      <div
                        className={`text-[11px] font-bold uppercase ${
                          singleYearSummary.totalDue > 0 ? 'text-rose-800' : 'text-emerald-800'
                        }`}
                      >
                        {numericYearChoice} Due
                      </div>
                      <div
                        className={`text-base sm:text-lg font-extrabold tabular-nums mt-0.5 ${
                          singleYearSummary.totalDue > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatCurrency(singleYearSummary.totalDue)}
                      </div>
                    </div>
                  </div>

                  {/* Month-by-month pending/paid badges for chosen year */}
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
                    <div className="text-xs font-bold text-slate-800 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        <span>{numericYearChoice} Month Status (Year Separated)</span>
                      </span>
                      {singleYearSummary.totalDue === 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-xs">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Fully Paid</span>
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {singleYearSummary.months.map((m) => (
                        <div
                          key={m.monthKey}
                          className={`px-2 py-1.5 rounded-lg border text-center text-[11px] tabular-nums ${
                            m.paid
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : m.expectedFee === 0
                              ? 'bg-slate-50 border-slate-200 text-slate-500'
                              : 'bg-rose-50 border-rose-200 text-rose-800'
                          }`}
                        >
                          <div className="font-bold">{MONTH_SHORT_NAMES[m.monthIdx]}</div>
                          <div className="text-[10px] font-semibold">
                            {m.paid
                              ? `✓ ₹${m.paidAmount}`
                              : m.expectedFee === 0
                              ? '—'
                              : `₹${m.dueAmount}`}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {pre2025Arrears > 0 && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                      <span className="text-amber-900 font-medium">
                        Member also has <strong>{formatCurrency(pre2025Arrears)}</strong> in Pre-2025 Old Ledger dues (hidden in single-year view).
                      </span>
                      <button
                        type="button"
                        onClick={() => setYearFilter('ALL')}
                        className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px] shrink-0 cursor-pointer"
                      >
                        View All
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* VIEW B: ALL YEARS + PRE-2025 OLD LEDGER BREAKDOWN */}
              {yearFilter === 'ALL' && allYearsBalance && (
                <div className="space-y-3">
                  {/* Pre-2025 Physical Ledger Block */}
                  {(pre2025Arrears > 0 || hasOldLedgerRef) && (
                    <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
                          <BookOpen className="w-4 h-4 text-amber-700" aria-hidden="true" />
                          <span>Dues Until 2025 (Pre-2025 Old Physical Ledger)</span>
                        </div>
                        <span
                          className={`text-sm font-extrabold tabular-nums px-2.5 py-0.5 rounded-full border ${
                            pre2025Arrears > 0
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {formatCurrency(pre2025Arrears)}
                        </span>
                      </div>

                      {hasOldLedgerRef && (
                        <div className="flex flex-wrap gap-2 text-[11px] text-amber-950">
                          {matchedResident.oldLedgerName && (
                            <span className="bg-white border border-amber-200 px-2.5 py-1 rounded-lg font-semibold">
                              Old Ledger Name: <strong className="font-malayalam">{matchedResident.oldLedgerName}</strong>
                            </span>
                          )}
                          {matchedResident.oldLedgerPageNo && (
                            <span className="bg-white border border-amber-200 px-2.5 py-1 rounded-lg font-semibold tabular-nums">
                              Page No: <strong>{matchedResident.oldLedgerPageNo}</strong>
                            </span>
                          )}
                          {matchedResident.oldLedgerOrderNo && (
                            <span className="bg-white border border-amber-200 px-2.5 py-1 rounded-lg font-semibold tabular-nums">
                              Order No: <strong>{matchedResident.oldLedgerOrderNo}</strong>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Yearly Breakdown Rows */}
                  {(() => {
                    const yearlyBreakdowns = sortedYears
                      .map((yr) => allYearsBalance.yearSummaries[yr])
                      .filter(Boolean);
                    return (
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                          Year-by-Year Ledger Summary ({yearlyBreakdowns.length} Years)
                        </div>
                        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
                          {yearlyBreakdowns.map((yrSummary) => {
                            const unpaidMonths = yrSummary.months.filter(
                              (m) => !m.paid && m.expectedFee > 0
                            );
                            return (
                              <div
                                key={yrSummary.year}
                                className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                              >
                                <div className="space-y-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-extrabold text-slate-900 text-sm tabular-nums">
                                      Year {yrSummary.year}
                                    </span>
                                    <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                                      Paid {formatCurrency(yrSummary.totalPaid)} / {formatCurrency(yrSummary.totalExpected)}
                                    </span>
                                  </div>
                                  {unpaidMonths.length > 0 ? (
                                    <div className="text-[11px] text-rose-700 font-medium">
                                      Due: {unpaidMonths.map((m) => MONTH_SHORT_NAMES[m.monthIdx]).join(', ')}
                                    </div>
                                  ) : (
                                    <div className="text-[11px] text-emerald-700 font-semibold">
                                      All 12 months settled ✓
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`px-2.5 py-1 rounded-full font-extrabold tabular-nums border ${
                                      yrSummary.totalDue > 0
                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    }`}
                                  >
                                    {yrSummary.totalDue > 0
                                      ? `Due ${formatCurrency(yrSummary.totalDue)}`
                                      : 'Settled ₹0'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenMemberDesk(yrSummary.year)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-800 hover:text-emerald-800 border border-slate-200 font-bold text-[11px] cursor-pointer transition"
                                  >
                                    Open {yrSummary.year}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Optional UPI QR Preview */}
              {showUpiQr && activeDueTotal > 0 && (
                <UpiQrCard
                  collector={activeCollector}
                  allCollectors={isAdmin ? collectors : undefined}
                  onChangeCollectorId={isAdmin ? setSelectedCollectorId : undefined}
                  amount={activeDueTotal}
                  note={`${matchedResident.permanentId} Sl#${displaySerial} ${
                    yearFilter === 'ALL' ? 'All Dues' : `Year ${numericYearChoice}`
                  }`}
                  title={`UPI QR — ${yearFilter === 'ALL' ? 'All-Years Due' : `Year ${numericYearChoice} Due`}`}
                  compact
                />
              )}

              {/* Footer Actions */}
              <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleShareWhatsApp}
                    className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    <Share2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    <span>WhatsApp Statement</span>
                  </button>

                  {activeDueTotal > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowUpiQr((v) => !v)}
                      className={`min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl border font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                        showUpiQr
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>{showUpiQr ? 'Hide UPI QR' : 'Show UPI QR'}</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenMemberDesk()}
                  className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition"
                >
                  <span>Open Member Desk</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
