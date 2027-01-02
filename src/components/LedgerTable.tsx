import React, { useState, useMemo, useEffect } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES, MONTH_SHORT_NAMES, Resident } from '../types';
import {
  calculateMonthlyFee,
  calculateYearlySummary,
  formatCurrency,
  formatStudentTimelineLabel,
  getEnrolledStudentsForYear,
  getFeeRuleForYear,
  getLiveCollectorBook,
  getReconciledLedgerEntries,
  getStudentsForYear,
  isEntryForCollector,
  isMonthPaymentForCollector,
  parseDateParts,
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
  CheckCircle2,
  Clock,
  Edit2,
  Download,
  Receipt,
  UserCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Calculator,
} from 'lucide-react';
import { MatrixBatchConfirmModal } from './modals/MatrixBatchConfirmModal';

interface LedgerTableProps {
  mode?: 'ledger' | 'matrix';
  tierFilter?: 'ALL' | 'STUDENT' | 'MAHALLU';
  onChangeTierFilter?: (tier: 'ALL' | 'STUDENT' | 'MAHALLU') => void;
  onQuickPay: (resident: Resident) => void;
  onEditResident: (residentId: string) => void;
  onOpenReceipt: (paymentDetails: any, resident: Resident, monthName: string) => void;
  onOpenDuesLookup?: () => void;
}

export const LedgerTable: React.FC<LedgerTableProps> = ({
  mode = 'ledger',
  tierFilter: controlledTierFilter,
  onChangeTierFilter,
  onQuickPay,
  onEditResident,
  onOpenReceipt,
  onOpenDuesLookup,
}) => {
  const {
    residents,
    collectors,
    ledgerEntries,
    institutionProfile,
    selectedYear,
    selectedMonthIdx,
    feeRules,
    currentUser,
    getMemberSerialForYear,
    setSelectedResidentId,
    toggleMonthPaymentDirect,
    batchSetMonthsPaidDirect,
    updateYearStudentCount,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const [tableTab, setTableTab] = useState<'all' | 'collected' | 'pending'>('all');
  const [collectorScope, setCollectorScope] = useState<'month' | 'year'>('month');
  const [adminPaidMode, setAdminPaidMode] = useState<'fee_month' | 'cash_date'>('fee_month');
  const [internalTierFilter, setInternalTierFilter] = useState<'ALL' | 'STUDENT' | 'MAHALLU'>('ALL');
  const tierFilter = controlledTierFilter ?? internalTierFilter;
  const setTierFilter = (next: 'ALL' | 'STUDENT' | 'MAHALLU') => {
    setInternalTierFilter(next);
    onChangeTierFilter?.(next);
  };
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [pendingMatrixPrompt, setPendingMatrixPrompt] = useState<{
    residentId: string;
    targetMonthIdx: number;
    serialNumber: number;
  } | null>(null);

  const isMatrixMode = mode === 'matrix';

  const activeMonthName = MONTH_NAMES[selectedMonthIdx];
  const activeMonthShort = MONTH_SHORT_NAMES[selectedMonthIdx];
  const activeMonthKey = `${activeMonthName} ${selectedYear}`;

  const reconciledEntries = useMemo(
    () => getReconciledLedgerEntries(ledgerEntries, residents, getMemberSerialForYear),
    [ledgerEntries, residents, getMemberSerialForYear]
  );

  const receiptTotalByKey = useMemo(() => {
    const map = new Map<string, number>();
    reconciledEntries.forEach((e) => {
      const sheet = (e.receiptNo || '').trim().toLowerCase();
      const book = (e.receiptBook || '').trim().toLowerCase();
      if (!sheet || sheet === 'checked' || sheet === 'migrated') return;
      map.set(`${e.residentId}::${book}::${sheet}`, e.amount);
      if (!map.has(`${e.residentId}::${sheet}`)) {
        map.set(`${e.residentId}::${sheet}`, e.amount);
      }
    });
    return map;
  }, [reconciledEntries]);

  const collectorDetailsByResident = useMemo(() => {
    const map = new Map<
      string,
      {
        totalAmount: number;
        fullReceiptAmount?: number;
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
      samplePayment?: any,
      fullReceiptAmount?: number
    ) => {
      const existing = map.get(residentId);
      if (!existing) {
        map.set(residentId, {
          totalAmount: amount,
          fullReceiptAmount,
          receiptCount: 1,
          latestDate: date,
          receiptBook,
          receiptNo,
          monthsLabels: monthsLabel ? [monthsLabel] : [],
          samplePayment: samplePayment || {
            paid: true,
            amount: fullReceiptAmount || amount,
            date,
            staff: currentUser.name,
            receiptBook,
            receiptSheet: receiptNo,
          },
        });
        return;
      }
      existing.totalAmount += amount;
      if (fullReceiptAmount && (!existing.fullReceiptAmount || fullReceiptAmount > existing.fullReceiptAmount)) {
        existing.fullReceiptAmount = fullReceiptAmount;
      }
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
    reconciledEntries.forEach((entry) => {
      if (!isEntryForCollector(entry, currentUser)) return;
      const d = parseDateParts(entry.date);
      const dateInYear = d !== null && d.year === selectedYear;
      const dateInMonth = dateInYear && d!.monthIdx === selectedMonthIdx;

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

    residents.forEach((res) => {
      if (matchedResidentViaLedger.has(res.id)) return;
      const keysToCheck =
        collectorScope === 'year'
          ? MONTH_NAMES.map((m) => `${m} ${selectedYear}`)
          : [activeMonthKey];

      keysToCheck.forEach((k) => {
        const p = res.months[k];
        if (isMonthPaymentForCollector(p, currentUser)) {
          const sheet = (p.receiptSheet || '').trim().toLowerCase();
          const book = (p.receiptBook || '').trim().toLowerCase();
          const fullAmt =
            receiptTotalByKey.get(`${res.id}::${book}::${sheet}`) ??
            receiptTotalByKey.get(`${res.id}::${sheet}`);
          addDetail(
            res.id,
            p.amount,
            p.date || '',
            p.receiptBook,
            p.receiptSheet,
            p.monthsPaidSpan || k,
            fullAmt ? { ...p, amount: fullAmt } : p,
            fullAmt
          );
        }
      });
    });

    return map;
  }, [
    isAdmin,
    reconciledEntries,
    receiptTotalByKey,
    residents,
    currentUser,
    selectedYear,
    selectedMonthIdx,
    activeMonthName,
    activeMonthKey,
    collectorScope,
  ]);

  const adminCashDateByResident = useMemo(() => {
    const map = new Map<
      string,
      {
        totalAmount: number;
        entriesCount: number;
        latestDate: string;
        staff: string;
        receiptBook: string;
        receiptNo: string;
      }
    >();
    if (!isAdmin) return map;

    residents.forEach((res) => {
      Object.entries(res.months).forEach(([_, p]) => {
        if (!p?.paid || !p.date) return;
        const d = parseDateParts(p.date);
        if (
          d !== null &&
          d.year === selectedYear &&
          d.monthIdx === selectedMonthIdx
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

  const pendingDuesCount = useMemo(() => {
    return residents.filter((resident) => {
      const isPaidThisMonth = !!resident.months[activeMonthKey]?.paid;
      if (isPaidThisMonth) return false;
      const calc = calculateMonthlyFee(resident, selectedYear, selectedMonthIdx, feeRules);
      return calc.fee > 0;
    }).length;
  }, [residents, activeMonthKey, selectedYear, selectedMonthIdx, feeRules]);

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

        if (!isMatrixMode && tableTab === 'collected') {
          if (!isAdmin) {
            if (!collectorDetailsByResident.has(resident.id)) return false;
          } else if (adminPaidMode === 'cash_date') {
            if (!adminCashDateByResident.has(resident.id)) return false;
          } else if (!isPaidThisMonth) {
            return false;
          }
        }

        const activeCalc = calculateMonthlyFee(resident, selectedYear, selectedMonthIdx, feeRules);
        if (!isMatrixMode && tableTab === 'pending' && (isPaidThisMonth || activeCalc.fee === 0)) {
          return false;
        }
        if (tierFilter === 'STUDENT' && activeCalc.activeCount === 0) return false;
        if (tierFilter === 'MAHALLU' && (activeCalc.activeCount > 0 || activeCalc.isExemptNoFee)) {
          return false;
        }

        return true;
      });
  }, [
    residents,
    isMatrixMode,
    tableTab,
    isAdmin,
    adminPaidMode,
    collectorDetailsByResident,
    adminCashDateByResident,
    tierFilter,
    selectedYear,
    selectedMonthIdx,
    activeMonthKey,
    feeRules,
    getMemberSerialForYear,
  ]);

  const tabCollectionTotal = useMemo(() => {
    if (isMatrixMode || tableTab !== 'collected') return 0;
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
    isMatrixMode,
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
    mode,
    tableTab,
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

  const paidTabCount = !isAdmin
    ? collectorDetailsByResident.size
    : adminPaidMode === 'cash_date'
    ? adminCashDateByResident.size
    : adminFeePaidCount;

  const selectedRule = getFeeRuleForYear(selectedYear, feeRules);

  return (
    <div className="bg-white rounded-2xl shadow-xs border border-slate-200 mb-10 min-h-[320px]">
      {/* Filter Toolbar */}
      <div id="ledger-filter-bar" className="p-3.5 sm:p-5 border-b border-slate-200 bg-white rounded-t-2xl">
        {/* MOBILE HORIZONTALLY SCROLLABLE FILTER PILLS (< md) */}
        {!isMatrixMode ? (
          <div className="md:hidden flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 text-xs font-bold whitespace-nowrap">
            <button
              type="button"
              onClick={() => {
                setTableTab('all');
                setTierFilter('ALL');
              }}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full border transition cursor-pointer shrink-0 tabular-nums ${
                tableTab === 'all' && tierFilter === 'ALL'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              All ({residents.length})
            </button>
            <button
              type="button"
              onClick={() => setTableTab('collected')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full border transition cursor-pointer shrink-0 tabular-nums ${
                tableTab === 'collected'
                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                  : 'bg-emerald-50/70 text-emerald-800 border-emerald-200'
              }`}
            >
              Paid ({paidTabCount})
            </button>
            <button
              type="button"
              onClick={() => setTableTab('pending')}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full border transition cursor-pointer shrink-0 tabular-nums ${
                tableTab === 'pending'
                  ? 'bg-rose-700 text-white border-rose-700 shadow-2xs'
                  : 'bg-rose-50/70 text-rose-800 border-rose-200'
              }`}
            >
              Pending ({pendingDuesCount})
            </button>
            <button
              type="button"
              onClick={() =>
                setTierFilter(tierFilter === 'MAHALLU' ? 'ALL' : 'MAHALLU')
              }
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full border transition cursor-pointer shrink-0 ${
                tierFilter === 'MAHALLU'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              Mahallu
            </button>
            <button
              type="button"
              onClick={() =>
                setTierFilter(tierFilter === 'STUDENT' ? 'ALL' : 'STUDENT')
              }
              className={`min-h-[38px] px-3.5 py-1.5 rounded-full border transition cursor-pointer shrink-0 ${
                tierFilter === 'STUDENT'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              Madrasa
            </button>
            {onOpenDuesLookup && (
              <button
                type="button"
                onClick={onOpenDuesLookup}
                className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition cursor-pointer shrink-0 inline-flex items-center gap-1.5"
              >
                <Calculator className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Get Dues</span>
              </button>
            )}
          </div>
        ) : (
          <div className="md:hidden flex items-center justify-between gap-2 flex-wrap mb-2">
            <h3 className="text-sm font-extrabold text-slate-900">
              12-Month Matrix ({selectedYear})
            </h3>
            <span className="text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full tabular-nums">
              ₹{selectedRule.studentFee}/std · ₹{selectedRule.mahalluFee} Mahallu
            </span>
          </div>
        )}

        {/* DESKTOP / TABLET TOOLBAR (md+) */}
        <div className={`${isMatrixMode ? 'flex' : 'hidden md:flex'} flex-col lg:flex-row lg:items-center justify-between gap-3`}>
          {!isMatrixMode ? (
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="inline-flex max-w-full overflow-x-auto bg-slate-100 p-1 rounded-xl text-xs font-semibold whitespace-nowrap border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setTableTab('all')}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer inline-flex items-center gap-1.5 ${
                    tableTab === 'all'
                      ? 'bg-white text-slate-900 shadow-xs font-bold border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>All Residents</span>
                  <span className="px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold tabular-nums">
                    {residents.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTableTab('collected')}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer inline-flex items-center gap-1.5 ${
                    tableTab === 'collected'
                      ? 'bg-emerald-700 text-white shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {!isAdmin ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Collected</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Paid in {activeMonthShort}</span>
                    </>
                  )}
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                      tableTab === 'collected'
                        ? 'bg-emerald-800 text-emerald-100'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {paidTabCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTableTab('pending')}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer inline-flex items-center gap-1.5 ${
                    tableTab === 'pending'
                      ? 'bg-rose-700 text-white shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>Pending Dues</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                      tableTab === 'pending'
                        ? 'bg-rose-800 text-rose-100'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {pendingDuesCount}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2.5 flex-wrap">
              <h3 className="text-base font-extrabold text-slate-900">
                12-Month Matrix ({selectedYear})
              </h3>
              <span className="text-xs font-medium text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full tabular-nums">
                ₹{selectedRule.studentFee}/std · ₹{selectedRule.mahalluFee} Mahallu · ₹0 Exempt
              </span>
            </div>
          )}

          {/* Category Dropdown, Get Dues & Single Export CSV Action */}
          <div className="flex items-center gap-2 flex-wrap">
            {onOpenDuesLookup && (
              <button
                type="button"
                onClick={onOpenDuesLookup}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                title="Look up member dues by single Year or All Years"
              >
                <Calculator className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Get Dues</span>
              </button>
            )}

            <select
              aria-label="Filter by category"
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as any)}
              className="min-h-[38px] md:min-h-0 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-600 cursor-pointer"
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
              className="hidden md:flex px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold items-center gap-1.5 transition cursor-pointer"
              title="Download Excel / CSV Register"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Sub-bar for Collector "Collected" details or Admin "Paid in Month" */}
        {!isMatrixMode && tableTab === 'collected' && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            {!isAdmin ? (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>Members Collected by {currentUser.name}:</span>
                  </span>
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full font-bold tabular-nums">
                    {filteredData.length} Members · {formatCurrency(tabCollectionTotal)}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setCollectorScope('month')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                        collectorScope === 'month'
                          ? 'bg-white text-emerald-700 font-bold shadow-2xs'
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
                          ? 'bg-white text-emerald-700 font-bold shadow-2xs'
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
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    <span>Members Paid in {activeMonthName} {selectedYear}:</span>
                  </span>
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full font-bold tabular-nums">
                    {filteredData.length} Members · {formatCurrency(tabCollectionTotal)}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-semibold border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setAdminPaidMode('fee_month')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition tabular-nums ${
                        adminPaidMode === 'fee_month'
                          ? 'bg-white text-emerald-700 font-bold shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {activeMonthShort} Fee Paid ({adminFeePaidCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminPaidMode('cash_date')}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition tabular-nums ${
                        adminPaidMode === 'cash_date'
                          ? 'bg-white text-emerald-700 font-bold shadow-2xs'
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

      {/* Render based on Mode: Standard Register (Mobile Cards + Desktop Table) vs 12-Month Matrix */}
      {!isMatrixMode ? (
        <>
          {/* MOBILE RESIDENT CARDS (< md) */}
          <div className="md:hidden p-3 space-y-3 bg-slate-50/70">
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

                const yearStudents = getStudentsForYear(resident, selectedYear);
                const displayStudents = yearStudents.filter(
                  (s) =>
                    s.joinedYear <= selectedYear &&
                    (s.stoppedYear === null || s.stoppedYear >= selectedYear)
                );

                return (
                  <div
                    key={`card-${resident.id}`}
                    className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-3"
                  >
                    {/* Top Row: ID + Serial vs Status Pill */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-600 font-mono tabular-nums">
                        {resident.permanentId} · Serial #{slNumber}
                      </span>

                      {tableTab === 'collected' && !isAdmin && collectorDetail ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenReceipt(
                              collectorDetail.samplePayment,
                              resident,
                              collectorDetail.monthsLabels.join(', ') || activeMonthKey
                            )
                          }
                          className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] px-2.5 py-1 rounded-full cursor-pointer tabular-nums"
                        >
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>
                            Paid {formatCurrency(collectorDetail.totalAmount)}
                            {collectorDetail.fullReceiptAmount &&
                            collectorDetail.fullReceiptAmount > collectorDetail.totalAmount
                              ? ` (of ₹${collectorDetail.fullReceiptAmount})`
                              : ''}
                          </span>
                        </button>
                      ) : tableTab === 'collected' && isAdmin && adminPaidMode === 'cash_date' && cashDetail ? (
                        <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] px-2.5 py-1 rounded-full tabular-nums">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>Paid {formatCurrency(cashDetail.totalAmount)}</span>
                        </span>
                      ) : isPaid ? (
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(monthPayment, resident, activeMonthKey)}
                          className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] px-2.5 py-1 rounded-full cursor-pointer tabular-nums"
                        >
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>Paid {formatCurrency(paidAmount)}</span>
                        </button>
                      ) : monthlyCalc.fee === 0 ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-semibold text-[11px]">
                          Exempt ₹0
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[11px] px-2.5 py-1 rounded-full tabular-nums">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>Pending {formatCurrency(dueAmount)}</span>
                        </span>
                      )}
                    </div>

                    {/* Body: Malayalam Name + English Name + Student/Tier Summary */}
                    <div>
                      <div className="font-extrabold text-base text-slate-900 font-malayalam leading-relaxed">
                        {resident.name}
                      </div>
                      {(resident.englishName || resident.houseName) && (
                        <div className="text-xs text-slate-600 mt-0.5">
                          {[resident.englishName, resident.houseName].filter(Boolean).join(' · ')}
                        </div>
                      )}
                      <div className="text-xs text-slate-600 font-medium mt-1.5 flex items-center gap-1.5 flex-wrap">
                        {displayStudents.length > 0 ? (
                          displayStudents.map((std) => {
                            const isStopped =
                              std.stoppedYear !== null && std.stoppedMonthIdx !== null;
                            return (
                              <span
                                key={std.id}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                  isStopped
                                    ? 'bg-slate-100 text-slate-500 border-slate-200 line-through'
                                    : 'bg-emerald-50/80 text-emerald-900 border-emerald-200'
                                }`}
                              >
                                <span className="font-malayalam">{std.name}</span>
                                <span className="text-[10px] text-emerald-700 font-bold">
                                  ({std.class})
                                </span>
                              </span>
                            );
                          })
                        ) : (
                          <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md text-[11px] font-semibold">
                            {monthlyCalc.isExemptNoFee
                              ? 'Exempt Tier'
                              : `Mahallu Tier · ₹${monthlyCalc.fee}`}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Action Row: Thumb-Friendly min-h-[44px] Buttons */}
                    <div className="flex items-center gap-2 pt-1">
                      {!isPaid && monthlyCalc.fee > 0 && (
                        <button
                          type="button"
                          onClick={() => onQuickPay(resident)}
                          className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center transition cursor-pointer shadow-xs"
                        >
                          Pay Now
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedResidentId(resident.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-xs flex items-center justify-center transition cursor-pointer"
                      >
                        Open Desk
                      </button>

                      {isAdmin && (
                        <button
                          type="button"
                          aria-label={`Edit Member ${resident.name}`}
                          onClick={() => onEditResident(resident.id)}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center transition cursor-pointer shrink-0"
                        >
                          <Edit2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center text-slate-600 text-sm bg-white rounded-2xl border border-slate-200">
                No records match the filter criteria.
              </div>
            )}
          </div>

          {/* DESKTOP DATA TABLE (md+) */}
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] font-bold tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 w-24">Sl &amp; ID</th>
                <th className="py-3 px-4">Resident Name</th>
                <th className="py-3 px-4">Enrolled Students</th>
                <th className="py-3 px-4 text-center">Fee Tier</th>
                <th className="py-3 px-4 text-right">Due</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-center">
                  {tableTab === 'collected' && !isAdmin
                    ? `Collected (${collectorScope === 'year' ? selectedYear : activeMonthShort})`
                    : tableTab === 'collected' && isAdmin && adminPaidMode === 'cash_date'
                    ? `Paid in ${activeMonthShort}`
                    : `Status (${activeMonthShort})`}
                </th>
                <th className="py-3 px-4 text-right">Actions</th>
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

                  const yearStudents = getStudentsForYear(resident, selectedYear);
                  const displayStudents = yearStudents.filter(
                    (s) =>
                      s.joinedYear <= selectedYear &&
                      (s.stoppedYear === null || s.stoppedYear >= selectedYear)
                  );

                  return (
                    <tr
                      key={resident.id}
                      className="hover:bg-slate-50/90 transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap align-top">
                        <div className="font-extrabold text-slate-900 text-sm tabular-nums">
                          #{slNumber}
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono mt-0.5 tabular-nums">
                          {resident.permanentId}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-bold text-slate-900 font-malayalam text-sm leading-relaxed">
                          {resident.name}
                        </div>
                        {(resident.englishName || resident.houseName) && (
                          <div className="text-xs text-slate-600 flex items-center gap-1.5 flex-wrap mt-0.5">
                            {resident.englishName && <span>{resident.englishName}</span>}
                            {resident.englishName && resident.houseName && <span>·</span>}
                            {resident.houseName && <span>{resident.houseName}</span>}
                          </div>
                        )}
                        {resident.successions && resident.successions.length > 0 && (
                          <span className="inline-block mt-1 text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-semibold border border-slate-200">
                            {resident.successions[0].relation}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 max-w-xs align-top">
                        {displayStudents.length > 0 ? (
                          <div className="space-y-1.5">
                            {displayStudents.map((std) => {
                              const isStopped =
                                std.stoppedYear !== null && std.stoppedMonthIdx !== null;
                              return (
                                <div key={std.id} className="text-[11px] flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`font-semibold font-malayalam leading-relaxed ${
                                      isStopped ? 'line-through text-slate-500' : 'text-slate-900'
                                    }`}
                                  >
                                    {std.name}
                                  </span>
                                  <span className="bg-slate-100 text-slate-700 text-[10px] px-1.5 py-0.5 rounded-md font-semibold">
                                    {std.class}
                                  </span>
                                  {isStopped ? (
                                    <span className="bg-slate-100 text-slate-600 text-[10px] px-1.5 py-0.5 rounded-md font-medium">
                                      Stopped {MONTH_SHORT_NAMES[std.stoppedMonthIdx ?? 0]} &apos;{std.stoppedYear?.toString().slice(2)}
                                    </span>
                                  ) : std.periods && std.periods.length > 1 ? (
                                    <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] px-1.5 py-0.5 rounded-md font-medium">
                                      {formatStudentTimelineLabel(std)}
                                    </span>
                                  ) : (
                                    <span
                                      className="bg-slate-100 text-slate-600 text-[10px] px-1.5 py-0.5 rounded-md"
                                      title={`Started ${MONTH_NAMES[std.joinedMonthIdx ?? 0]} ${std.joinedYear}`}
                                    >
                                      From {MONTH_SHORT_NAMES[std.joinedMonthIdx ?? 0]} &apos;{String(std.joinedYear).slice(2)}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => onEditResident(resident.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                              >
                                <Edit2 className="w-3 h-3" aria-hidden="true" />
                                <span>Edit Students</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs text-slate-600">
                              Mahallu Tier ({selectedYear})
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => onEditResident(resident.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                              >
                                <Edit2 className="w-3 h-3" aria-hidden="true" />
                                <span>Add / Edit</span>
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-center whitespace-nowrap align-top">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${
                            monthlyCalc.activeCount > 0
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {monthlyCalc.activeCount > 0
                            ? `${monthlyCalc.activeCount} Studying (₹${monthlyCalc.fee})`
                            : monthlyCalc.isExemptNoFee
                            ? 'Exempt (₹0)'
                            : `Mahallu ₹${monthlyCalc.fee}`}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-rose-700 tabular-nums align-top">
                        {formatCurrency(dueAmount)}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-emerald-700 tabular-nums align-top">
                        {formatCurrency(paidAmount)}
                      </td>

                      <td className="py-3.5 px-4 text-center whitespace-nowrap align-top">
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
                              className="inline-flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px] px-2.5 py-0.5 rounded-full cursor-pointer tabular-nums"
                              title="View receipt details"
                            >
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>{formatCurrency(collectorDetail.totalAmount)} Settled</span>
                            </button>
                            <div className="text-[11px] text-slate-600 font-medium mt-1 tabular-nums">
                              {collectorDetail.receiptBook} / #{collectorDetail.receiptNo}
                              {collectorDetail.latestDate ? ` · ${collectorDetail.latestDate}` : ''}
                              {collectorDetail.fullReceiptAmount &&
                                collectorDetail.fullReceiptAmount > collectorDetail.totalAmount && (
                                  <span className="block text-[10px] font-bold text-emerald-700">
                                    Receipt Total: {formatCurrency(collectorDetail.fullReceiptAmount)}
                                  </span>
                                )}
                            </div>
                          </div>
                        ) : tableTab === 'collected' && isAdmin && adminPaidMode === 'cash_date' && cashDetail ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] px-2.5 py-0.5 rounded-full tabular-nums">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>{formatCurrency(cashDetail.totalAmount)} Paid</span>
                            </span>
                            <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                              {cashDetail.staff.split(' ')[0]} · #{cashDetail.receiptNo} · {cashDetail.latestDate}
                            </div>
                          </div>
                        ) : isPaid ? (
                          <div>
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(monthPayment, resident, activeMonthKey)}
                              className="inline-flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px] px-2.5 py-0.5 rounded-full cursor-pointer"
                              title="Open receipt"
                            >
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>Paid</span>
                            </button>
                            <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                              {monthPayment.staff.split(' ')[0]} · #{monthPayment.receiptSheet}
                            </div>
                          </div>
                        ) : monthlyCalc.fee === 0 ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold text-[11px]">
                            Exempt
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-rose-50 text-rose-700 font-bold text-[11px] px-2.5 py-0.5 rounded-full border border-rose-200">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>Due</span>
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isPaid && monthlyCalc.fee > 0 && (
                            <button
                              type="button"
                              onClick={() => onQuickPay(resident)}
                              className="bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-600 font-semibold px-2.5 py-1 rounded-lg text-[11px] transition cursor-pointer"
                            >
                              Pay Now
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedResidentId(resident.id);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="bg-white hover:bg-slate-50 text-slate-700 font-semibold px-2.5 py-1 rounded-lg text-[11px] border border-slate-300 transition cursor-pointer"
                          >
                            Open Desk
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              aria-label={`Edit Member ${resident.name}`}
                              onClick={() => onEditResident(resident.id)}
                              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition cursor-pointer"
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
                  <td colSpan={8} className="py-12 text-center text-slate-600">
                    No records match the filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </>
      ) : (
        /* 12-MONTH MATRIX INTERACTIVE GRID VIEW (Sticky first col + Pastel pills) */
        <div className="overflow-auto max-h-[70dvh] relative">
          <table className="w-full min-w-[1020px] table-fixed text-left text-xs border-separate border-spacing-0">
            <thead className="bg-slate-50 text-slate-700 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="py-3 px-2.5 sm:px-3 sticky top-0 left-0 bg-slate-50 z-30 w-36 sm:w-52 text-left border-b border-r border-slate-200 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)]">
                  SL # / Resident Name
                </th>
                <th
                  className="py-3 px-1 sticky top-0 bg-slate-50 text-slate-700 z-20 w-14 text-center border-b border-r border-slate-200"
                  title="Type number to update student count"
                >
                  Std
                </th>
                {MONTH_SHORT_NAMES.map((mShort) => (
                  <th
                    key={mShort}
                    className="py-3 px-1 sticky top-0 bg-slate-50 text-slate-700 z-20 text-center w-14 sm:w-16 border-b border-slate-200"
                  >
                    {mShort}
                  </th>
                ))}
                <th className="py-3 px-3 sticky top-0 text-right bg-slate-50 text-emerald-700 z-20 w-24 border-b border-l border-slate-200">
                  Paid
                </th>
                <th className="py-3 px-3 sticky top-0 text-right bg-slate-50 text-rose-700 z-20 w-24 border-b border-slate-200">
                  Due
                </th>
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
                      {/* Sticky Combined SL # / Resident Name First Column */}
                      <td className="py-2 px-2.5 sm:px-3 sticky left-0 bg-white group-hover:bg-slate-50 z-10 w-36 sm:w-52 border-b border-r border-slate-200 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)]">
                        <div className="flex items-center justify-between gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedResidentId(resident.id);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="text-left min-w-0 flex-1 cursor-pointer group/name"
                            title="Open Member Detail Desk"
                          >
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-600 font-mono tabular-nums">
                              <span className="font-bold text-slate-900">#{slNumber}</span>
                              <span>·</span>
                              <span>{resident.permanentId}</span>
                            </div>
                            <div className="font-bold text-slate-900 font-malayalam text-xs truncate group-hover/name:text-emerald-700 leading-relaxed">
                              {resident.name}
                            </div>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              aria-label={`Edit Member ${resident.name}`}
                              onClick={() => onEditResident(resident.id)}
                              className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer shrink-0"
                              title="Edit Member Details"
                            >
                              <Edit2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Editable Student Count */}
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
                          className="w-10 py-1 text-center font-bold text-xs tabular-nums bg-slate-50 hover:bg-white focus:bg-white border border-slate-300 focus:border-emerald-600 rounded-md focus:ring-1 focus:ring-emerald-600 focus:outline-none transition"
                          title={`Type student count (0 = ${
                            resident.exemptMahalluFee
                              ? 'Exempt ₹0'
                              : `Mahallu ₹${selectedRule.mahalluFee}`
                          }, 1+ = ₹${selectedRule.studentFee}/std)`}
                        />
                      </td>

                      {/* 12 Months Pastel Cells */}
                      {yearSummary.months.map((m) => {
                        const isPaid = m.paid;

                        return (
                          <td
                            key={m.monthKey}
                            className="py-1.5 px-1 text-center whitespace-nowrap border-b border-slate-200"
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
                                  className="w-full min-h-[34px] sm:min-h-[28px] py-1 px-1 rounded-lg bg-emerald-50 hover:bg-rose-50 text-emerald-700 hover:text-rose-700 border border-emerald-200 hover:border-rose-200 font-bold text-[10px] cursor-pointer transition flex items-center justify-center group/btn tabular-nums"
                                  title={`Paid ₹${m.paidAmount} (${m.paymentDetails?.staff || 'Checked'}). Click to uncheck`}
                                >
                                  <span className="md:group-hover/btn:hidden">✓ ₹{m.paidAmount}</span>
                                  <span className="hidden md:group-hover/btn:inline text-[9px]">Uncheck</span>
                                </button>

                                {m.paymentDetails && (
                                  <button
                                    type="button"
                                    aria-label={`View receipt for ${resident.name} ${m.monthName}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenReceipt(m.paymentDetails, resident, m.monthName);
                                    }}
                                    className="opacity-0 group-hover/cell:opacity-100 absolute -top-1.5 -right-1 bg-slate-900 text-white rounded-full p-0.5 transition shadow z-10 cursor-pointer"
                                    title="View Full Receipt"
                                  >
                                    <Receipt className="w-2.5 h-2.5" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            ) : m.expectedFee === 0 ? (
                              <span
                                className="w-full min-h-[34px] sm:min-h-[28px] py-1 px-1 rounded-lg bg-slate-100 text-slate-600 font-semibold text-[10px] flex items-center justify-center"
                                title="₹0 (No Mahallu Fee / Not Enrolled)"
                              >
                                —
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
                                className="w-full min-h-[34px] sm:min-h-[28px] py-1 px-1 rounded-lg bg-rose-50 hover:bg-emerald-50 text-rose-700 hover:text-emerald-700 font-bold text-[10px] border border-rose-200 hover:border-emerald-200 cursor-pointer transition flex items-center justify-center tabular-nums"
                                title={`Due ₹${m.expectedFee}. Click to mark paid`}
                              >
                                <span className="sm:hidden">Due</span>
                                <span className="hidden sm:inline">Due ₹{m.expectedFee}</span>
                              </button>
                            )}
                          </td>
                        );
                      })}

                      <td className="py-2 px-3 text-right font-bold text-emerald-700 whitespace-nowrap border-b border-l border-slate-200 tabular-nums">
                        {formatCurrency(yearSummary.totalPaid)}
                      </td>

                      <td className="py-2 px-3 text-right font-bold text-rose-700 whitespace-nowrap border-b border-slate-200 tabular-nums">
                        {formatCurrency(yearSummary.totalDue)}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={16} className="py-12 text-center text-slate-600">
                    No records match the filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Bar */}
      {totalFiltered > 0 && (
        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 rounded-b-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-slate-600 font-medium tabular-nums">
              Showing <span className="font-bold text-slate-900">{pageStartIdx + 1}–{pageEndIdx}</span> of{' '}
              <span className="font-bold text-slate-900">{totalFiltered}</span>
            </span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="min-h-[40px] sm:min-h-0 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-emerald-600 cursor-pointer"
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
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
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
                    className={`min-w-[36px] sm:min-w-[28px] min-h-[40px] sm:min-h-0 px-2 py-1 rounded-lg font-bold transition cursor-pointer border tabular-nums ${
                      item === safePage
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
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
                className="min-h-[40px] sm:min-h-0 inline-flex items-center gap-1 px-3 sm:px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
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
