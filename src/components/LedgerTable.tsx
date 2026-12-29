import React, { useState, useMemo, useEffect } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES, MONTH_SHORT_NAMES, Resident, Student, CLASSES_LIST } from '../types';
import {
  calculateMonthlyFee,
  calculateYearlySummary,
  doesStudentMatchQuery,
  formatCurrency,
  formatStudentTimelineLabel,
  getEnrolledStudentsForYear,
  getFeeRuleForYear,
  getLiveCollectorBook,
  getStudentsForYear,
  isEntryForCollector,
  isMonthPaymentForCollector,
  searchStudentsForYear,
} from '../utils/feeCalculator';
import {
  buildCollectionReportText,
  shareAsText,
  shareCollectionRowsAsPdf,
  ShareCollectionRow,
} from '../utils/shareReportUtils';
import { ShareFormatActions } from './ShareFormatActions';
import { exportYearRegisterToCSV } from '../utils/exportUtils';
import {
  Search,
  CheckCircle2,
  Clock,
  Edit2,
  FileSpreadsheet,
  Users,
  Download,
  Zap,
  Receipt,
  Sparkles,
  GraduationCap,
  Lock,
  Unlock,
  UserCheck,
  Calendar,
  Copy,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { MatrixBatchConfirmModal } from './modals/MatrixBatchConfirmModal';
import { StudentSearchDropdown } from './StudentSearchDropdown';

interface LedgerTableProps {
  onQuickPay: (resident: Resident) => void;
  onEditResident: (residentId: string) => void;
  onOpenReceipt: (paymentDetails: any, resident: Resident, monthName: string) => void;
}

export const LedgerTable: React.FC<LedgerTableProps> = ({
  onQuickPay,
  onEditResident,
  onOpenReceipt,
}) => {
  const {
    residents,
    collectors,
    ledgerEntries,
    institutionProfile,
    years,
    selectedYear,
    selectedMonthIdx,
    feeRules,
    currentUser,
    getMemberSerialForYear,
    setSelectedResidentId,
    toggleMonthPaymentDirect,
    batchSetMonthsPaidDirect,
    updateYearStudentCount,
    copyYearStudents,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const [tableTab, setTableTab] = useState<'all' | 'collected' | 'pending' | 'matrix'>('all');
  const [collectorScope, setCollectorScope] = useState<'month' | 'year'>('month');
  const [adminPaidMode, setAdminPaidMode] = useState<'fee_month' | 'cash_date'>('fee_month');
  const [tableSearch, setTableSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [showStudentDropdown, setShowStudentDropdown] = useState(false);
  const [tierFilter, setTierFilter] = useState<'ALL' | 'STUDENT' | 'MAHALLU'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [pendingMatrixPrompt, setPendingMatrixPrompt] = useState<{
    residentId: string;
    targetMonthIdx: number;
    serialNumber: number;
  } | null>(null);

  const otherYears = useMemo(
    () => years.filter((y) => y !== selectedYear).sort((a, b) => a - b),
    [years, selectedYear]
  );
  const [copySourceYear, setCopySourceYear] = useState<number>(() => {
    const maxYr = years.length > 0 ? Math.max(...years) : selectedYear;
    if (selectedYear < maxYr) return maxYr;
    return years.includes(selectedYear - 1) ? selectedYear - 1 : selectedYear;
  });
  const [copyOnlyEmpty, setCopyOnlyEmpty] = useState<boolean>(true);
  const [copyBannerMsg, setCopyBannerMsg] = useState<string | null>(null);

  useEffect(() => {
    const maxYr = years.length > 0 ? Math.max(...years) : selectedYear;
    if (selectedYear < maxYr) {
      setCopySourceYear(maxYr);
    } else if (years.includes(selectedYear - 1)) {
      setCopySourceYear(selectedYear - 1);
    } else if (otherYears.length > 0) {
      setCopySourceYear(otherYears[otherYears.length - 1]);
    }
    setCopyBannerMsg(null);
  }, [selectedYear, years, otherYears]);

  const handleCopyStudentsIntoSelectedYear = () => {
    if (!copySourceYear || copySourceYear === selectedYear) return;
    const scopeLabel = copyOnlyEmpty
      ? `only families currently at 0 Std in ${selectedYear}`
      : `all families in ${selectedYear} (replacing ${selectedYear} Std counts)`;
    if (
      !window.confirm(
        `Copy student data from Year ${copySourceYear} to Year ${selectedYear}?\n\n` +
          `This will save students separately for Year ${selectedYear} (${scopeLabel}).\n` +
          `Year ${copySourceYear} and all other years stay safely isolated.`
      )
    ) {
      return;
    }
    const res = copyYearStudents(copySourceYear, selectedYear, { onlyFillEmpty: copyOnlyEmpty });
    setCopyBannerMsg(
      res.updatedCount > 0
        ? `Copied students from ${copySourceYear} to ${selectedYear} (${res.updatedCount} families saved separately).`
        : `All families already match or had existing students in ${selectedYear}.`
    );
  };

  const activeMonthName = MONTH_NAMES[selectedMonthIdx];
  const activeMonthShort = MONTH_SHORT_NAMES[selectedMonthIdx];
  const activeMonthKey = `${activeMonthName} ${selectedYear}`;

  // Details map of members collected by the active Collector
  const collectorDetailsByResident = useMemo(() => {
    const map = new Map<
      string,
      {
        totalAmount: number;
        receiptCount: number;
        latestDate: string;
        receiptBook: string;
        receiptNo: string;
        monthsLabels: string[];
        samplePayment: any;
      }
    >();
    if (isAdmin) return map;

    const addDetail = (
      residentId: string,
      amount: number,
      date: string,
      receiptBook: string,
      receiptNo: string,
      monthsLabel: string,
      samplePayment?: any
    ) => {
      const existing = map.get(residentId);
      if (!existing) {
        map.set(residentId, {
          totalAmount: amount,
          receiptCount: 1,
          latestDate: date,
          receiptBook,
          receiptNo,
          monthsLabels: monthsLabel ? [monthsLabel] : [],
          samplePayment: samplePayment || {
            paid: true,
            amount,
            date,
            staff: currentUser.name,
            receiptBook,
            receiptSheet: receiptNo,
          },
        });
        return;
      }
      existing.totalAmount += amount;
      existing.receiptCount += 1;
      if (date >= existing.latestDate) {
        existing.latestDate = date;
        existing.receiptBook = receiptBook;
        existing.receiptNo = receiptNo;
        if (samplePayment) existing.samplePayment = samplePayment;
      }
      if (monthsLabel && !existing.monthsLabels.includes(monthsLabel)) {
        existing.monthsLabels.push(monthsLabel);
      }
    };

    const matchedResidentViaLedger = new Set<string>();
    ledgerEntries.forEach((entry) => {
      if (!isEntryForCollector(entry, currentUser)) return;
      const d = entry.date ? new Date(entry.date) : null;
      const dateInYear = d && !isNaN(d.getTime()) && d.getFullYear() === selectedYear;
      const dateInMonth = dateInYear && d!.getMonth() === selectedMonthIdx;

      const inScope =
        collectorScope === 'year'
          ? entry.year === selectedYear || Boolean(dateInYear)
          : (entry.year === selectedYear && entry.collectionMonth.startsWith(activeMonthName)) ||
            Boolean(dateInMonth);

      if (!inScope) return;
      matchedResidentViaLedger.add(entry.residentId);
      addDetail(
        entry.residentId,
        entry.amount,
        entry.date || '',
        entry.receiptBook,
        entry.receiptNo,
        entry.monthsCovered || entry.collectionMonth
      );
    });

    // Fallback: include residents whose month records attribute collection to this collector without duplicate ledger inflation
    residents.forEach((res) => {
      if (matchedResidentViaLedger.has(res.id)) return;
      const keysToCheck =
        collectorScope === 'year'
          ? MONTH_NAMES.map((m) => `${m} ${selectedYear}`)
          : [activeMonthKey];

      keysToCheck.forEach((k) => {
        const p = res.months[k];
        if (isMonthPaymentForCollector(p, currentUser)) {
          addDetail(
            res.id,
            p.amount,
            p.date || '',
            p.receiptBook,
            p.receiptSheet,
            p.monthsPaidSpan || k,
            p
          );
        }
      });
    });

    return map;
  }, [
    isAdmin,
    ledgerEntries,
    residents,
    currentUser,
    selectedYear,
    selectedMonthIdx,
    activeMonthName,
    activeMonthKey,
    collectorScope,
  ]);

  // Cash payments made during activeMonthName selectedYear (used by Admin "Paid on Date" option)
  const adminCashDateByResident = useMemo(() => {
    const map = new Map<
      string,
      { totalAmount: number; entriesCount: number; latestDate: string; staff: string; receiptBook: string; receiptNo: string }
    >();
    if (!isAdmin) return map;

    residents.forEach((res) => {
      Object.entries(res.months).forEach(([_, p]) => {
        if (!p?.paid || !p.date) return;
        const d = new Date(p.date);
        if (
          !isNaN(d.getTime()) &&
          d.getFullYear() === selectedYear &&
          d.getMonth() === selectedMonthIdx
        ) {
          const prev = map.get(res.id);
          if (!prev) {
            map.set(res.id, {
              totalAmount: p.amount,
              entriesCount: 1,
              latestDate: p.date,
              staff: p.staff,
              receiptBook: p.receiptBook,
              receiptNo: p.receiptSheet,
            });
          } else {
            prev.totalAmount += p.amount;
            prev.entriesCount += 1;
            if (p.date >= prev.latestDate) {
              prev.latestDate = p.date;
              prev.staff = p.staff;
              prev.receiptBook = p.receiptBook;
              prev.receiptNo = p.receiptSheet;
            }
          }
        }
      });
    });

    return map;
  }, [isAdmin, residents, selectedYear, selectedMonthIdx]);

  const adminFeePaidCount = useMemo(
    () => residents.filter((r) => !!r.months[activeMonthKey]?.paid).length,
    [residents, activeMonthKey]
  );

  // Filtered residents list
  const filteredData = useMemo(() => {
    return residents
      .slice()
      .sort((a, b) => {
        const slA = getMemberSerialForYear(a, selectedYear);
        const slB = getMemberSerialForYear(b, selectedYear);
        return slA - slB;
      })
      .filter((resident) => {
        const isPaidThisMonth = !!resident.months[activeMonthKey]?.paid;

        if (tableTab === 'collected') {
          if (!isAdmin) {
            if (!collectorDetailsByResident.has(resident.id)) return false;
          } else if (adminPaidMode === 'cash_date') {
            if (!adminCashDateByResident.has(resident.id)) return false;
          } else {
            if (!isPaidThisMonth) return false;
          }
        }
        // Tier & pending filter
        const activeCalc = calculateMonthlyFee(resident, selectedYear, selectedMonthIdx, feeRules);
        if (tableTab === 'pending' && (isPaidThisMonth || activeCalc.fee === 0)) return false;
        if (tierFilter === 'STUDENT' && activeCalc.activeCount === 0) return false;
        if (tierFilter === 'MAHALLU' && (activeCalc.activeCount > 0 || activeCalc.isExemptNoFee)) {
          return false;
        }

        // Text search
        if (tableSearch.trim()) {
          const q = tableSearch.toLowerCase().trim();
          const sl = getMemberSerialForYear(resident, selectedYear).toString();
          const matchesSerial = sl.includes(q) || resident.permanentId.toLowerCase().includes(q);
          const matchesName = resident.name.toLowerCase().includes(q);
          const matchesEnglish = resident.englishName && resident.englishName.toLowerCase().includes(q);
          const matchesHouse = resident.houseName && resident.houseName.toLowerCase().includes(q);
          const matchesStudents = getStudentsForYear(resident, selectedYear).some((s) =>
            s.name.toLowerCase().includes(q)
          );

          if (!matchesSerial && !matchesName && !matchesEnglish && !matchesHouse && !matchesStudents) {
            return false;
          }
        }

        // Dedicated student name & class search
        if (studentSearch.trim()) {
          const yearStudents = getStudentsForYear(resident, selectedYear).filter(
            (s) =>
              s.joinedYear <= selectedYear &&
              (s.stoppedYear === null || s.stoppedYear >= selectedYear)
          );
          if (!yearStudents.some((s) => doesStudentMatchQuery(s, studentSearch))) {
            return false;
          }
        }

        return true;
      });
  }, [
    residents,
    tableTab,
    isAdmin,
    adminPaidMode,
    collectorDetailsByResident,
    adminCashDateByResident,
    tierFilter,
    tableSearch,
    studentSearch,
    selectedYear,
    selectedMonthIdx,
    activeMonthKey,
    feeRules,
    getMemberSerialForYear,
  ]);

  const studentMatches = useMemo(
    () => searchStudentsForYear(residents, studentSearch, selectedYear, getMemberSerialForYear),
    [residents, studentSearch, selectedYear, getMemberSerialForYear]
  );

  const tabCollectionTotal = useMemo(() => {
    if (tableTab !== 'collected') return 0;
    if (!isAdmin) {
      return filteredData.reduce(
        (sum, r) => sum + (collectorDetailsByResident.get(r.id)?.totalAmount || 0),
        0
      );
    }
    if (adminPaidMode === 'cash_date') {
      return filteredData.reduce(
        (sum, r) => sum + (adminCashDateByResident.get(r.id)?.totalAmount || 0),
        0
      );
    }
    return filteredData.reduce(
      (sum, r) => sum + (r.months[activeMonthKey]?.amount || 0),
      0
    );
  }, [
    tableTab,
    isAdmin,
    adminPaidMode,
    filteredData,
    collectorDetailsByResident,
    adminCashDateByResident,
    activeMonthKey,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    tableTab,
    tableSearch,
    studentSearch,
    tierFilter,
    selectedYear,
    selectedMonthIdx,
    collectorScope,
    adminPaidMode,
    pageSize,
  ]);

  const totalFiltered = filteredData.length;
  const effectivePageSize = pageSize > 0 ? pageSize : Math.max(1, totalFiltered);
  const totalPages = Math.max(1, Math.ceil(totalFiltered / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIdx = totalFiltered === 0 ? 0 : (safePage - 1) * effectivePageSize;
  const pageEndIdx = Math.min(totalFiltered, pageStartIdx + effectivePageSize);

  const paginatedData = useMemo(() => {
    if (pageSize <= 0) return filteredData;
    return filteredData.slice(pageStartIdx, pageStartIdx + effectivePageSize);
  }, [filteredData, pageSize, pageStartIdx, effectivePageSize]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages: (number | 'ellipsis')[] = [1];
    if (safePage > 3) pages.push('ellipsis');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p++) pages.push(p);
    if (safePage < totalPages - 2) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [totalPages, safePage]);

  const buildLedgerShareRows = (): ShareCollectionRow[] => {
    return filteredData.map((r) => {
      const sl = getMemberSerialForYear(r, selectedYear);
      if (!isAdmin) {
        const d = collectorDetailsByResident.get(r.id);
        return {
          slNo: sl,
          permanentId: r.permanentId,
          residentName: r.name,
          receiptBook: d?.receiptBook || getLiveCollectorBook(collectors, currentUser),
          receiptNo: d?.receiptNo || '',
          date: d?.latestDate || '',
          monthsCovered: d?.monthsLabels.join(', ') || activeMonthName,
          amount: d?.totalAmount || 0,
        };
      }
      if (adminPaidMode === 'cash_date') {
        const c = adminCashDateByResident.get(r.id);
        return {
          slNo: sl,
          permanentId: r.permanentId,
          residentName: r.name,
          receiptBook: c?.receiptBook || 'Book',
          receiptNo: c?.receiptNo || '',
          date: c?.latestDate || '',
          monthsCovered: `${c?.entriesCount || 1} mo(s) paid`,
          collectorName: c?.staff,
          amount: c?.totalAmount || 0,
        };
      }
      const mp = r.months[activeMonthKey];
      return {
        slNo: sl,
        permanentId: r.permanentId,
        residentName: r.name,
        receiptBook: mp?.receiptBook || 'Book',
        receiptNo: mp?.receiptSheet || '',
        date: mp?.date || '',
        monthsCovered: activeMonthKey,
        collectorName: mp?.staff,
        amount: mp?.amount || 0,
      };
    });
  };

  const getSharePeriodAndTitle = () => {
    if (!isAdmin) {
      return {
        title: `COLLECTED BY ${currentUser.name.toUpperCase()}`,
        periodLabel:
          collectorScope === 'year'
            ? `Full Year ${selectedYear}`
            : `${activeMonthName} ${selectedYear}`,
        collectorLabel: `${currentUser.name} (${getLiveCollectorBook(collectors, currentUser)})`,
      };
    }
    return {
      title:
        adminPaidMode === 'cash_date'
          ? `CASH RECEIVED IN ${activeMonthName.toUpperCase()} ${selectedYear}`
          : `MEMBERS PAID FOR ${activeMonthName.toUpperCase()} ${selectedYear}`,
      periodLabel: `${activeMonthName} ${selectedYear}`,
      collectorLabel: undefined,
    };
  };

  const handleShareCollectedText = async () => {
    const meta = getSharePeriodAndTitle();
    const rows = buildLedgerShareRows();
    const text = buildCollectionReportText({
      institutionProfile,
      title: meta.title,
      periodLabel: meta.periodLabel,
      collectorLabel: meta.collectorLabel,
      totalAmount: tabCollectionTotal,
      totalFamilies: rows.length,
      rows,
    });
    await shareAsText({ title: `${meta.title} (${meta.periodLabel})`, text });
  };

  const handleShareCollectedPdf = async () => {
    const meta = getSharePeriodAndTitle();
    const rows = buildLedgerShareRows();
    await shareCollectionRowsAsPdf({
      institutionProfile,
      title: meta.title,
      periodLabel: meta.periodLabel,
      collectorLabel: meta.collectorLabel,
      totalAmount: tabCollectionTotal,
      totalFamilies: rows.length,
      rows,
      fileName: `Collected_${selectedYear}_${activeMonthShort}.pdf`,
      mode: 'share',
    });
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 mb-12 min-h-[320px]">
      {/* Table Toolbar with View Switcher Tabs */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/80 rounded-t-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* View Mode Tabs requested by user */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex max-w-full overflow-x-auto bg-slate-200/80 p-0.5 rounded-lg text-xs font-semibold whitespace-nowrap">
              <button
                type="button"
                onClick={() => setTableTab('all')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer ${
                  tableTab === 'all'
                    ? 'bg-slate-900 text-emerald-400 shadow-sm font-bold border border-slate-800'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                All<span className="hidden sm:inline"> Residents</span> ({residents.length})
              </button>
              <button
                type="button"
                onClick={() => setTableTab('collected')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer inline-flex items-center gap-1 ${
                  tableTab === 'collected'
                    ? 'bg-emerald-700 text-white shadow-sm font-bold'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {!isAdmin ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Collected ({collectorDetailsByResident.size})</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      Paid in {activeMonthShort} (
                      {adminPaidMode === 'cash_date'
                        ? adminCashDateByResident.size
                        : adminFeePaidCount}
                      )
                    </span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setTableTab('pending')}
                className={`px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer ${
                  tableTab === 'pending'
                    ? 'bg-rose-700 text-white shadow-sm font-bold'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Pending Dues
              </button>
              <button
                type="button"
                onClick={() => setTableTab('matrix')}
                className={`inline-flex px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer items-center gap-1 ${
                  tableTab === 'matrix'
                    ? 'bg-slate-950 text-emerald-400 shadow-sm font-bold border border-slate-800'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
                title="12-Month Matrix Register"
              >
                <FileSpreadsheet
                  className={`w-3.5 h-3.5 ${tableTab === 'matrix' ? 'text-emerald-400' : 'text-emerald-700'}`}
                  aria-hidden="true"
                />
                <span>12-Mo Matrix</span>
              </button>
            </div>

            <span className="text-xs text-slate-600 font-medium">
              {totalFiltered > 0 ? (
                <>
                  Showing{' '}
                  <span className="font-bold text-slate-800">
                    {pageStartIdx + 1}–{pageEndIdx}
                  </span>{' '}
                  of <span className="font-bold text-slate-800">{totalFiltered}</span>
                  {totalFiltered !== residents.length ? ` (${residents.length} total)` : ''}
                </>
              ) : (
                <>Showing <span className="font-bold text-slate-800">0</span> of {residents.length}</>
              )}
            </span>
          </div>

          {/* Search & Tier Filter */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search person by Name, Serial Number, or ID"
                placeholder="Search person by Name, Sl #, ID..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
              />
            </div>

            <div className="relative min-w-[210px]">
              <GraduationCap className="w-3.5 h-3.5 text-emerald-700 absolute left-2.5 top-2.5 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search student by Name or Class"
                placeholder="Search Student Name, Class..."
                value={studentSearch}
                onFocus={() => setShowStudentDropdown(true)}
                onBlur={() => {
                  setTimeout(() => setShowStudentDropdown(false), 150);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setShowStudentDropdown(false);
                }}
                onChange={(e) => {
                  setStudentSearch(e.target.value);
                  setShowStudentDropdown(true);
                }}
                className="w-full pl-8 pr-7 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none"
              />
              {studentSearch && (
                <button
                  type="button"
                  aria-label="Clear student filter"
                  onClick={() => {
                    setStudentSearch('');
                    setShowStudentDropdown(false);
                  }}
                  className="absolute right-2 top-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              {showStudentDropdown && studentSearch.trim() && (
                <StudentSearchDropdown
                  year={selectedYear}
                  matches={studentMatches}
                  limit={35}
                  className="left-0 right-0 sm:w-72"
                  onSelect={(match) => {
                    setSelectedResidentId(match.resident.id);
                    setShowStudentDropdown(false);
                    window.scrollTo({ top: 120, behavior: 'smooth' });
                  }}
                />
              )}
            </div>

            <select
              aria-label="Filter by Fee Category"
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as any)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none font-medium"
            >
              <option value="ALL">All Categories</option>
              <option value="STUDENT">Madrasa Students</option>
              <option value="MAHALLU">Mahallu Only</option>
            </select>

            <button
              type="button"
              onClick={() =>
                exportYearRegisterToCSV({
                  residents,
                  year: selectedYear,
                  feeRules,
                  getMemberSerialForYear,
                })
              }
              className="px-2.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-blue-100 border border-blue-700/60 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
              title="Download Excel / CSV Register"
            >
              <Download className="w-3.5 h-3.5 text-blue-300" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Sub-bar for Collector "Collected" details or Admin "Paid in Month" filter */}
        {tableTab === 'collected' && (
          <div className="mt-3 pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            {!isAdmin ? (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-700" />
                    <span>Members Collected by {currentUser.name}:</span>
                  </span>
                  <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded font-bold">
                    {filteredData.length} Members • {formatCurrency(tabCollectionTotal)}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex bg-slate-200/80 p-0.5 rounded-lg text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setCollectorScope('month')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                        collectorScope === 'month'
                          ? 'bg-white text-emerald-800 font-bold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {activeMonthShort} {selectedYear}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCollectorScope('year')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                        collectorScope === 'year'
                          ? 'bg-white text-emerald-800 font-bold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All {selectedYear}
                    </button>
                  </div>
                  <ShareFormatActions
                    compact
                    label="Share"
                    onShareText={handleShareCollectedText}
                    onSharePdf={handleShareCollectedPdf}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-emerald-700" />
                    <span>Members Paid in {activeMonthName} {selectedYear}:</span>
                  </span>
                  <span className="bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded font-bold">
                    {filteredData.length} Members • {formatCurrency(tabCollectionTotal)}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex bg-slate-200/80 p-0.5 rounded-lg text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setAdminPaidMode('fee_month')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                        adminPaidMode === 'fee_month'
                          ? 'bg-white text-emerald-800 font-bold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {activeMonthShort} Fee Paid ({adminFeePaidCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminPaidMode('cash_date')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                        adminPaidMode === 'cash_date'
                          ? 'bg-white text-blue-800 font-bold shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Paid on {activeMonthShort} Date ({adminCashDateByResident.size})
                    </button>
                  </div>
                  <ShareFormatActions
                    compact
                    label="Share"
                    onShareText={handleShareCollectedText}
                    onSharePdf={handleShareCollectedPdf}
                  />
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Render based on selected Tab: Standard Table vs 12-Month Matrix */}
      {tableTab !== 'matrix' ? (
        /* STANDARD REGISTER LEDGER TABLE */
        <div className="overflow-auto max-h-[68dvh] sm:max-h-[72vh] relative">
          <table className="w-full text-left text-xs border-separate border-spacing-0">
            <thead className="bg-slate-900 text-slate-200 uppercase text-[11px] font-bold tracking-wider">
              <tr>
                <th className="py-3 px-4 w-28 text-emerald-400 sticky top-0 bg-slate-900 z-20 border-b border-slate-800">Sl No & ID</th>
                <th className="py-3 px-4 sticky top-0 bg-slate-900 z-20 border-b border-slate-800">Resident Name (Malayalam)</th>
                <th className="py-3 px-4 sticky top-0 bg-slate-900 z-20 border-b border-slate-800">Students & Status</th>
                <th className="py-3 px-4 text-center sticky top-0 bg-slate-900 z-20 border-b border-slate-800">Active Count</th>
                <th className="py-3 px-4 text-right sticky top-0 bg-slate-900 z-20 border-b border-slate-800">Debit (Due ₹)</th>
                <th className="py-3 px-4 text-right sticky top-0 bg-slate-900 z-20 border-b border-slate-800">Credit (Paid ₹)</th>
                <th className="py-3 px-4 text-center sticky top-0 bg-slate-900 z-20 border-b border-slate-800">
                  {tableTab === 'collected' && !isAdmin
                    ? `Collected Details (${collectorScope === 'year' ? selectedYear : activeMonthShort})`
                    : tableTab === 'collected' && isAdmin && adminPaidMode === 'cash_date'
                    ? `Paid During ${activeMonthShort}`
                    : `Status (${activeMonthName})`}
                </th>
                <th className="py-3 px-4 text-right sticky top-0 bg-slate-900 z-20 border-b border-slate-800">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedData.length > 0 ? (
                paginatedData.map((resident) => {
                  const slNumber = getMemberSerialForYear(resident, selectedYear);
                  const monthlyCalc = calculateMonthlyFee(
                    resident,
                    selectedYear,
                    selectedMonthIdx,
                    feeRules
                  );
                  const monthPayment = resident.months[activeMonthKey];
                  const isPaid = !!monthPayment?.paid;
                  const paidAmount = isPaid ? monthPayment.amount : 0;
                  const dueAmount = isPaid
                    ? Math.max(0, monthlyCalc.fee - paidAmount)
                    : monthlyCalc.fee;
                  const collectorDetail = collectorDetailsByResident.get(resident.id);
                  const cashDetail = adminCashDateByResident.get(resident.id);

                  return (
                    <tr
                      key={resident.id}
                      className="hover:bg-slate-100/70 transition-colors group"
                    >
                      {/* Sl No & Permanent ID */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-extrabold text-slate-900 font-mono text-sm">
                          #{slNumber}
                        </div>
                        <div className="text-[10px] text-slate-600 font-mono bg-slate-100 inline-block px-1.5 py-0.2 rounded mt-0.5 border border-slate-200">
                          {resident.permanentId}
                        </div>
                      </td>

                      {/* Resident Name (Malayalam & English) */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 font-malayalam text-sm">
                          {resident.name}
                        </div>
                        <div className="text-[11px] text-slate-600 flex items-center gap-1.5 flex-wrap">
                          {resident.englishName && <span>{resident.englishName}</span>}
                          {resident.houseName && (
                            <>
                              <span>•</span>
                              <span>{resident.houseName}</span>
                            </>
                          )}
                        </div>
                        {resident.successions && resident.successions.length > 0 && (
                          <span className="inline-block mt-0.5 text-[10px] bg-blue-50 text-blue-900 px-1.5 py-0.2 rounded font-semibold border border-blue-200">
                            {resident.successions[0].relation}
                          </span>
                        )}
                      </td>

                      {/* Enrolled Students & Stopped tags */}
                      <td className="py-3.5 px-4 max-w-xs">
                        {(() => {
                          const yearStudents = getStudentsForYear(resident, selectedYear);
                          const displayStudents = yearStudents.filter(
                            (s) =>
                              s.joinedYear <= selectedYear &&
                              (s.stoppedYear === null || s.stoppedYear >= selectedYear)
                          );
                          return displayStudents.length > 0 ? (
                          <div className="space-y-1">
                            <div className="space-y-0.5">
                              {displayStudents.map((std) => {
                                const isStopped =
                                  std.stoppedYear !== null && std.stoppedMonthIdx !== null;
                                const isStudentMatched =
                                  studentSearch.trim().length > 0 &&
                                  doesStudentMatchQuery(std, studentSearch);
                                return (
                                  <div
                                    key={std.id}
                                    className={`text-[11px] flex items-center gap-1.5 ${
                                      isStudentMatched
                                        ? 'bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5'
                                        : ''
                                    }`}
                                  >
                                    <span
                                      className={`font-medium font-malayalam ${
                                        isStopped
                                          ? 'line-through text-slate-600'
                                          : 'text-slate-800'
                                      }`}
                                    >
                                      {std.name}
                                    </span>
                                    <span className="bg-slate-100 text-slate-700 text-[10px] px-1 py-0.2 rounded border border-slate-200">
                                      {std.class}
                                    </span>
                                    <span
                                      className="bg-blue-50 text-blue-800 text-[9px] px-1 py-0.2 rounded font-semibold border border-blue-200"
                                      title={`Started ${MONTH_NAMES[std.joinedMonthIdx ?? 0]} ${std.joinedYear}`}
                                    >
                                      Started {MONTH_SHORT_NAMES[std.joinedMonthIdx ?? 0]} '{String(std.joinedYear).slice(2)}
                                    </span>
                                    {isStopped ? (
                                      <span className="bg-slate-100 text-slate-700 text-[9px] px-1 py-0.2 rounded font-semibold border border-slate-300">
                                        Stopped {MONTH_SHORT_NAMES[std.stoppedMonthIdx ?? 0]} '{std.stoppedYear?.toString().slice(2)}
                                      </span>
                                    ) : std.periods && std.periods.length > 1 ? (
                                      <span className="bg-emerald-50 text-emerald-800 text-[9px] px-1 py-0.2 rounded font-semibold border border-emerald-200">
                                        {formatStudentTimelineLabel(std)}
                                      </span>
                                    ) : null}
                                  </div>
                                );
                              })}
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => onEditResident(resident.id)}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-1.5 py-0.5 rounded transition cursor-pointer"
                                title="Edit Student Names & Details"
                              >
                                <Edit2 className="w-2.5 h-2.5" />
                                <span>Edit Students</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] text-slate-600 italic">
                              Mahallu Tier (No active students in {selectedYear})
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => onEditResident(resident.id)}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 hover:text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-1.5 py-0.5 rounded transition cursor-pointer"
                                title="Add or Edit Students"
                              >
                                <Edit2 className="w-2.5 h-2.5" aria-hidden="true" />
                                <span>Add / Edit</span>
                              </button>
                            )}
                          </div>
                        );
                        })()}
                      </td>

                      {/* Active Count & Monthly Fee */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                            monthlyCalc.activeCount > 0
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : monthlyCalc.isExemptNoFee
                              ? 'bg-slate-100 text-slate-700 border border-slate-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {monthlyCalc.activeCount > 0
                            ? `${monthlyCalc.activeCount} Studying (₹${monthlyCalc.fee})`
                            : monthlyCalc.isExemptNoFee
                            ? 'No Mahallu Fee (₹0)'
                            : `0 (Mahallu ₹${monthlyCalc.fee})`}
                        </span>
                      </td>

                      {/* Debit (Due ₹) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-rose-700">
                        {formatCurrency(dueAmount)}
                      </td>

                      {/* Credit (Paid ₹) */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-emerald-700">
                        {formatCurrency(paidAmount)}
                      </td>

                      {/* Status Badge / Collector or Paid-in-Month Details */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {tableTab === 'collected' && !isAdmin && collectorDetail ? (
                          <div className="inline-flex flex-col items-center">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenReceipt(
                                  collectorDetail.samplePayment,
                                  resident,
                                  collectorDetail.monthsLabels.join(', ') || activeMonthKey
                                )
                              }
                              className="inline-flex items-center gap-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-2xs cursor-pointer"
                              title="View receipt details"
                            >
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>{formatCurrency(collectorDetail.totalAmount)} Collected</span>
                            </button>
                            <div className="text-[10px] text-slate-700 font-semibold mt-1">
                              {collectorDetail.receiptBook} / #{collectorDetail.receiptNo}
                              {collectorDetail.latestDate ? ` • ${collectorDetail.latestDate}` : ''}
                            </div>
                            {collectorDetail.monthsLabels.length > 0 && (
                              <div className="text-[9px] text-blue-800 bg-blue-50 border border-blue-200 px-1.5 py-0.2 rounded mt-0.5 max-w-[190px] truncate">
                                {collectorDetail.monthsLabels.join(', ')}
                              </div>
                            )}
                          </div>
                        ) : tableTab === 'collected' && isAdmin && adminPaidMode === 'cash_date' && cashDetail ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 bg-blue-700 text-white font-bold text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-2xs">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>{formatCurrency(cashDetail.totalAmount)} PAID</span>
                            </span>
                            <div className="text-[10px] text-slate-700 font-semibold mt-1">
                              {cashDetail.staff.split(' ')[0]} • #{cashDetail.receiptNo} • {cashDetail.latestDate}
                            </div>
                            <div className="text-[9px] text-slate-600">
                              {cashDetail.entriesCount} month{cashDetail.entriesCount > 1 ? 's' : ''} paid
                            </div>
                          </div>
                        ) : isPaid ? (
                          <div>
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(monthPayment, resident, activeMonthKey)}
                              className="inline-flex items-center gap-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider shadow-2xs cursor-pointer"
                              title="Open receipt"
                            >
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>PAID</span>
                            </button>
                            <div className="text-[9px] text-slate-600 mt-0.5">
                              {monthPayment.staff.split(' ')[0]} • #{monthPayment.receiptSheet}
                              {monthPayment.date ? ` • ${monthPayment.date}` : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-800 font-bold text-[10px] px-2 py-0.5 rounded-full uppercase tracking-wider border border-rose-200">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>DUE</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedResidentId(resident.id);
                              window.scrollTo({ top: 120, behavior: 'smooth' });
                            }}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold px-2 py-1 rounded text-[11px] border border-slate-300 transition cursor-pointer"
                            title="Load in Collection Desk"
                          >
                            Open Desk
                          </button>

                          {!isPaid && (
                            <button
                              type="button"
                              onClick={() => onQuickPay(resident)}
                              className="bg-gradient-to-r from-emerald-700 to-emerald-800 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold px-2.5 py-1 rounded text-[11px] transition cursor-pointer shadow-sm"
                            >
                              Pay Now
                            </button>
                          )}

                          {isAdmin && (
                            <button
                              type="button"
                              aria-label={`Edit Member ${resident.name}`}
                              onClick={() => onEditResident(resident.id)}
                              className="p-1 text-slate-600 hover:text-slate-900 transition cursor-pointer"
                              title="Edit Member"
                            >
                              <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-600">
                    No records match the filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* 12-MONTH MATRIX INTERACTIVE GRID VIEW */
        <div className="relative">
          {isAdmin && otherYears.length > 0 && (
            <div className="px-4 py-2.5 bg-emerald-50/80 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-emerald-950 flex items-center gap-1.5">
                  <Copy className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Year {selectedYear} Students (Saved Separately):</span>
                </span>
                <select
                  aria-label="Select year to copy students from"
                  value={copySourceYear}
                  onChange={(e) => setCopySourceYear(Number(e.target.value))}
                  className="bg-white border border-emerald-300 rounded-md px-2 py-1 text-xs font-bold text-slate-800"
                >
                  {otherYears.map((yr) => (
                    <option key={yr} value={yr}>
                      From {yr}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={copyOnlyEmpty}
                    onChange={(e) => setCopyOnlyEmpty(e.target.checked)}
                    className="rounded text-emerald-700"
                  />
                  <span>Only fill 0 Std rows</span>
                </label>
                <button
                  type="button"
                  onClick={handleCopyStudentsIntoSelectedYear}
                  className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-600 text-white rounded-md font-bold text-[11px] shadow-2xs cursor-pointer transition"
                >
                  Copy {copySourceYear} &rarr; {selectedYear}
                </button>
              </div>
              {copyBannerMsg ? (
                <span className="text-[11px] font-bold text-emerald-800">{copyBannerMsg}</span>
              ) : (
                <span className="text-[11px] text-slate-600 font-medium">
                  Rate ({selectedYear}): ₹{getFeeRuleForYear(selectedYear, feeRules).studentFee}/std •{' '}
                  ₹{getFeeRuleForYear(selectedYear, feeRules).mahalluFee} Mahallu • ₹0 Exempt
                </span>
              )}
            </div>
          )}
          <div className="overflow-auto max-h-[68dvh] sm:max-h-[72vh] relative">
            <table className="w-full min-w-[1128px] table-fixed text-left text-xs border-separate border-spacing-0">
              <thead className="bg-slate-950 text-slate-200 uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="py-2.5 px-1.5 sticky top-0 left-0 bg-slate-950 text-emerald-400 z-40 w-16 text-center text-[10px] border-b border-r border-slate-800">
                    Sl / ID
                  </th>
                  <th className="py-2.5 px-2.5 sticky top-0 left-16 bg-slate-950 text-slate-200 z-40 w-36 sm:w-44 text-left border-b border-r border-slate-800">
                    Name
                  </th>
                  <th className="py-2.5 px-1 sticky top-0 bg-slate-900 text-sky-300 z-30 w-14 text-center border-b border-r border-slate-800" title="Type number to update student count">
                    Std
                  </th>
                  {MONTH_SHORT_NAMES.map((mShort) => (
                    <th key={mShort} className="py-2.5 px-1 sticky top-0 bg-slate-950 text-slate-200 z-30 text-center w-14 border-b border-slate-800">
                      {mShort}
                    </th>
                  ))}
                  <th className="py-2.5 px-2.5 sticky top-0 text-right bg-slate-900 text-emerald-300 z-30 w-24 border-b border-slate-800">Total Paid</th>
                  <th className="py-2.5 px-2.5 sticky top-0 text-right bg-slate-900 text-rose-400 z-30 w-24 border-b border-slate-800">Annual Due</th>
                </tr>
              </thead>
              <tbody>
                {paginatedData.length > 0 ? (
                  paginatedData.map((resident) => {
                  const yearSummary = calculateYearlySummary(resident, selectedYear, feeRules);
                  const slNumber = getMemberSerialForYear(resident, selectedYear);
                  const activeStudentsCount = getEnrolledStudentsForYear(resident, selectedYear).length;

                  return (
                    <tr key={resident.id} className="hover:bg-slate-50 transition group">
                      {/* Sl # on Top, ID Number Stacked Under */}
                      <td className="py-1.5 px-1.5 font-mono sticky left-0 bg-white group-hover:bg-slate-50 shadow-sm whitespace-nowrap z-20 w-16 text-center border-b border-r border-slate-200">
                        <div className="font-extrabold text-slate-900 text-xs leading-tight">
                          #{slNumber}
                        </div>
                        <div className="text-[10px] text-slate-600 font-medium leading-none mt-0.5">
                          {resident.permanentId}
                        </div>
                      </td>

                      {/* Member Name */}
                      <td
                        onClick={() => {
                          if (isAdmin) onEditResident(resident.id);
                        }}
                        className={`py-2 px-2.5 font-bold text-slate-800 font-malayalam sticky left-16 bg-white group-hover:bg-slate-50 shadow-sm whitespace-nowrap truncate w-36 sm:w-44 z-20 border-b border-r border-slate-200 ${
                          isAdmin ? 'cursor-pointer hover:text-blue-700' : ''
                        }`}
                        title={isAdmin ? 'Click to edit member & student details' : resident.name}
                      >
                        {resident.name}
                      </td>

                      {/* Type-a-Number Students Column (No + button, no student details clutter) */}
                      <td className="py-1.5 px-1 text-center whitespace-nowrap bg-white group-hover:bg-slate-50 border-b border-r border-slate-200 w-14">
                        <input
                          type="number"
                          aria-label={`Student count for ${resident.name}`}
                          min={0}
                          max={15}
                          value={activeStudentsCount}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            updateYearStudentCount(
                              resident.id,
                              selectedYear,
                              isNaN(val) ? 0 : Math.max(0, val)
                            );
                          }}
                          className="w-10 py-1 text-center font-bold text-xs bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 focus:border-emerald-600 rounded focus:ring-1 focus:ring-emerald-500 focus:outline-none transition shadow-2xs"
                          title={`Type student count (0 = ${
                            resident.exemptMahalluFee
                              ? 'No Mahallu Fee ₹0'
                              : `Mahallu ₹${getFeeRuleForYear(selectedYear, feeRules).mahalluFee}`
                          }, 1+ = ₹${getFeeRuleForYear(selectedYear, feeRules).studentFee}/std)`}
                        />
                      </td>

                      {/* 12 Months Interactive Direct Check-Off Cells */}
                      {yearSummary.months.map((m) => {
                        const isPaid = m.paid;

                        return (
                          <td
                            key={m.monthKey}
                            className="py-1 px-0.5 text-center whitespace-nowrap border-b border-slate-200"
                          >
                            {isPaid ? (
                              <div className="relative group/cell flex items-center justify-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    toggleMonthPaymentDirect({
                                      residentId: resident.id,
                                      year: selectedYear,
                                      monthIdx: m.monthIdx,
                                    });
                                  }}
                                  className="w-full py-1.5 px-0.5 rounded bg-emerald-700 hover:bg-rose-600 text-white font-bold text-[10px] cursor-pointer transition shadow-2xs flex items-center justify-center group/btn active:scale-95"
                                  title={`Paid ₹${m.paidAmount} (${m.paymentDetails?.staff || 'Checked'}). Click to uncheck / mark unpaid`}
                                >
                                  <span className="md:group-hover/btn:hidden">₹{m.paidAmount}</span>
                                  <span className="hidden md:group-hover/btn:inline text-[9px]">✕ Uncheck</span>
                                </button>

                                {m.paymentDetails && (
                                  <button
                                    type="button"
                                    aria-label={`View receipt for ${resident.name} ${m.monthName}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenReceipt(m.paymentDetails, resident, m.monthName);
                                    }}
                                    className="opacity-0 group-hover/cell:opacity-100 absolute -top-1 -right-1 bg-slate-950 hover:bg-slate-800 text-emerald-400 rounded-full p-0.5 transition shadow z-10 cursor-pointer"
                                    title="View Full Receipt"
                                  >
                                    <Receipt className="w-2.5 h-2.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            ) : m.expectedFee === 0 ? (
                              <span
                                className="w-full py-1.5 px-0.5 rounded bg-slate-100 text-slate-600 font-semibold text-[10px] border border-slate-200 flex items-center justify-center"
                                title="₹0 (No Mahallu Fee / Student not started or paused)"
                              >
                                ₹0
                              </span>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Mark ${m.monthName} paid for ${resident.name}`}
                                onClick={() => {
                                  const hasPriorUnpaid = yearSummary.months.some(
                                    (prevM) =>
                                      prevM.monthIdx < m.monthIdx &&
                                      !prevM.paid &&
                                      prevM.expectedFee > 0
                                  );
                                  if (hasPriorUnpaid) {
                                    setPendingMatrixPrompt({
                                      residentId: resident.id,
                                      targetMonthIdx: m.monthIdx,
                                      serialNumber: slNumber,
                                    });
                                  } else {
                                    toggleMonthPaymentDirect({
                                      residentId: resident.id,
                                      year: selectedYear,
                                      monthIdx: m.monthIdx,
                                    });
                                  }
                                }}
                                className="w-full py-1.5 px-0.5 rounded bg-slate-100 hover:bg-emerald-700 text-slate-700 hover:text-white font-semibold text-[11px] border border-dashed border-slate-300 hover:border-emerald-700 cursor-pointer transition shadow-2xs group flex items-center justify-center active:scale-95"
                                title={`Due ₹${m.expectedFee}. Click to mark paid (prompts if earlier months are unpaid)`}
                              >
                                <span className="md:group-hover:hidden">-</span>
                                <span className="hidden md:group-hover:inline font-bold text-[9px]">
                                  ✓ ₹{m.expectedFee}
                                </span>
                              </button>
                            )}
                          </td>
                        );
                      })}

                      <td className="py-2.5 px-3 text-right font-extrabold text-emerald-800 whitespace-nowrap bg-emerald-50/50 border-b border-slate-200">
                        {formatCurrency(yearSummary.totalPaid)}
                      </td>

                      <td className="py-2.5 px-3 text-right font-extrabold text-rose-700 whitespace-nowrap bg-rose-50/50 border-b border-slate-200">
                        {formatCurrency(yearSummary.totalDue)}
                      </td>
                    </tr>
                  );
                })
                ) : (
                  <tr>
                    <td colSpan={17} className="py-10 text-center text-slate-600">
                      No records match the filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination Bar (keeps search, filtering, CSV & totals across full dataset while rendering 25-100 DOM rows cleanly) */}
      {totalFiltered > 0 && (
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 rounded-b-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-slate-600 font-medium">
              Rows <span className="font-bold text-slate-900">{pageStartIdx + 1}–{pageEndIdx}</span> of{' '}
              <span className="font-bold text-slate-900">{totalFiltered}</span>
            </span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="bg-white border border-slate-300 rounded-md px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
              <option value={0}>All ({totalFiltered})</option>
            </select>
          </div>

          {totalPages > 1 && (
            <nav aria-label="Ledger pagination" className="flex items-center gap-1 flex-wrap justify-center">
              <button
                type="button"
                aria-label="Previous page"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Prev</span>
              </button>

              {pageNumbers.map((item, idx) =>
                item === 'ellipsis' ? (
                  <span key={`el-${idx}`} className="px-1.5 text-slate-600 font-bold">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    aria-label={`Page ${item}`}
                    aria-current={item === safePage ? 'page' : undefined}
                    onClick={() => setCurrentPage(item)}
                    className={`min-w-[28px] px-2 py-1 rounded-md font-bold transition cursor-pointer border ${
                      item === safePage
                        ? 'bg-slate-900 text-emerald-400 border-slate-900 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {item}
                  </button>
                )
              )}

              <button
                type="button"
                aria-label="Next page"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      )}

      {/* Smart Permission Prompt for Marking Prior Unpaid Months in 12-Month Matrix */}
      <MatrixBatchConfirmModal
        isOpen={pendingMatrixPrompt !== null}
        resident={
          pendingMatrixPrompt
            ? residents.find((r) => r.id === pendingMatrixPrompt.residentId) || null
            : null
        }
        year={selectedYear}
        targetMonthIdx={pendingMatrixPrompt?.targetMonthIdx ?? 0}
        serialNumber={pendingMatrixPrompt?.serialNumber ?? 1}
        feeRules={feeRules}
        onConfirmSelected={(monthIndices) => {
          if (!pendingMatrixPrompt) return;
          batchSetMonthsPaidDirect({
            residentId: pendingMatrixPrompt.residentId,
            year: selectedYear,
            upToMonthIdx: pendingMatrixPrompt.targetMonthIdx,
            monthIndices,
          });
          setPendingMatrixPrompt(null);
        }}
        onConfirmSingle={() => {
          if (!pendingMatrixPrompt) return;
          toggleMonthPaymentDirect({
            residentId: pendingMatrixPrompt.residentId,
            year: selectedYear,
            monthIdx: pendingMatrixPrompt.targetMonthIdx,
          });
          setPendingMatrixPrompt(null);
        }}
        onClose={() => setPendingMatrixPrompt(null)}
      />
    </div>
  );
};
