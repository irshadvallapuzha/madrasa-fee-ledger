import React, { useState, useMemo } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES, MONTH_SHORT_NAMES, Resident } from '../types';
import {
  YearMonthItem,
  calculateMonthlyFee,
  formatCurrency,
  formatCrossYearMonthsSpan,
  getEnrolledStudentsForYear,
  getFeeRuleForYear,
  getSelectablePayYears,
  normalizeSortedYearMonths,
} from '../utils/feeCalculator';
import {
  Smartphone,
  Search,
  CreditCard,
  GraduationCap,
  Printer,
} from 'lucide-react';

interface MobileCollectorViewProps {
  onShowReceipt: (receiptData: any) => void;
  onExitMobile: () => void;
  onOpenUsthadReport?: () => void;
}

export const MobileCollectorView: React.FC<MobileCollectorViewProps> = ({
  onShowReceipt,
  onExitMobile,
  onOpenUsthadReport,
}) => {
  const {
    residents,
    collectors,
    feeRules,
    years,
    selectedYear,
    selectedMonthIdx,
    currentUser,
    institutionProfile,
    getMemberSerialForYear,
    recordPayment,
  } = useMadrasa();

  const payYears = useMemo(() => getSelectablePayYears(years), [years]);

  // Active collector from current user or selection
  const defaultCol = useMemo(() => {
    if (currentUser.role === 'usthad' && currentUser.collectorId) {
      return collectors.find((c) => c.id === currentUser.collectorId) || collectors[0];
    }
    return collectors[0];
  }, [currentUser, collectors]);

  const [activeCollectorId, setActiveCollectorId] = useState<string>(
    defaultCol?.id || collectors[0]?.id || ''
  );

  const activeCollector = useMemo(() => {
    return collectors.find((c) => c.id === activeCollectorId) || collectors[0];
  }, [collectors, activeCollectorId]);

  // Selected Resident for collection (supports cross-year receipts)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedResidentId, setSelectedResidentId] = useState<string | null>(null);
  const [mobilePayYear, setMobilePayYear] = useState<number>(selectedYear);
  const [selectedMonths, setSelectedMonths] = useState<YearMonthItem[]>([
    { year: selectedYear, monthIdx: selectedMonthIdx },
  ]);

  const currentResident = useMemo(() => {
    if (!selectedResidentId) return null;
    return residents.find((r) => r.id === selectedResidentId) || null;
  }, [residents, selectedResidentId]);

  // Filtered residents list (including active year serial)
  const filteredResidents = useMemo(() => {
    if (!searchQuery.trim()) return residents;
    const q = searchQuery.toLowerCase().trim();
    const matches = residents.filter((r) => {
      const yearSerial = getMemberSerialForYear(r, selectedYear).toString();
      return (
        yearSerial.includes(q) ||
        r.serialNumber.toString().includes(q) ||
        r.permanentId.toLowerCase().includes(q) ||
        r.formattedSerial.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.englishName && r.englishName.toLowerCase().includes(q)) ||
        (r.houseName && r.houseName.toLowerCase().includes(q))
      );
    });
    return matches.sort((a, b) => {
      const aExact =
        getMemberSerialForYear(a, selectedYear).toString() === q ||
        a.serialNumber.toString() === q;
      const bExact =
        getMemberSerialForYear(b, selectedYear).toString() === q ||
        b.serialNumber.toString() === q;
      if (aExact && !bExact) return -1;
      if (!aExact && bExact) return 1;
      return getMemberSerialForYear(a, selectedYear) - getMemberSerialForYear(b, selectedYear);
    });
  }, [residents, searchQuery, selectedYear]);

  // Total fee calculation
  const totalAmount = useMemo(() => {
    if (!currentResident) return 0;
    return selectedMonths.reduce((sum, item) => {
      const { fee } = calculateMonthlyFee(currentResident, item.year, item.monthIdx, feeRules);
      return sum + fee;
    }, 0);
  }, [currentResident, selectedMonths, feeRules]);

  const toggleMonth = (mIdx: number) => {
    const exists = selectedMonths.some(
      (i) => i.year === mobilePayYear && i.monthIdx === mIdx
    );
    if (exists) {
      setSelectedMonths(
        selectedMonths.filter((i) => !(i.year === mobilePayYear && i.monthIdx === mIdx))
      );
    } else {
      setSelectedMonths(
        normalizeSortedYearMonths([...selectedMonths, { year: mobilePayYear, monthIdx: mIdx }])
      );
    }
  };

  const currentYearSerial = currentResident
    ? getMemberSerialForYear(currentResident, selectedYear)
    : 1;

  const handleCollect = () => {
    if (!currentResident || selectedMonths.length === 0 || !activeCollector) return;

    const receiptSheet = String(activeCollector.currentReceiptNo);
    const date = new Date().toISOString().split('T')[0];

    const res = recordPayment({
      residentId: currentResident.id,
      year: mobilePayYear,
      monthIndices: selectedMonths.map((i) => i.monthIdx),
      yearMonths: selectedMonths,
      collectorName: activeCollector.name,
      receiptBook: activeCollector.receiptBook,
      receiptSheet,
      date,
    });

    onShowReceipt({
      receiptNo: res.receiptSheet,
      receiptBook: activeCollector.receiptBook,
      collector: activeCollector.name,
      residentName: currentResident.name,
      folio: `${selectedYear}/#${currentYearSerial}`,
      monthsSpan: res.monthsSpan,
      amount: res.totalAmount,
      date,
      paymentMode: 'Cash',
      justRecorded: true,
    });

    setSelectedMonths([]);
  };

  return (
    <div className="max-w-md mx-auto bg-slate-100 min-h-[90vh] pb-24 shadow-lg rounded-2xl overflow-hidden border border-slate-300 text-xs">
      {/* Mobile Collector Header */}
      <div className="bg-emerald-950 text-white p-4 sticky top-0 z-20 shadow-md">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-sm leading-tight">Field Usthad Mode</h2>
              <span className="text-[10px] text-emerald-300 block">
                {institutionProfile.institutionName} ({institutionProfile.regNo}) • Mobile Desk
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenUsthadReport && (
              <button
                onClick={onOpenUsthadReport}
                className="text-xs bg-blue-600 hover:bg-blue-500 text-white font-bold px-2.5 py-1 rounded-lg cursor-pointer flex items-center gap-1 shadow-sm"
                title="Print current collection report"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Report</span>
              </button>
            )}
            <button
              onClick={onExitMobile}
              className="text-xs bg-emerald-800 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg font-medium cursor-pointer"
            >
              Exit
            </button>
          </div>
        </div>

        {/* Collector Switcher */}
        <div className="bg-emerald-900/90 rounded-lg p-2 text-xs flex items-center justify-between border border-emerald-800">
          <span className="text-emerald-300 font-medium">Usthad:</span>
          <select
            aria-label="Select Collector Usthad"
            value={activeCollectorId}
            disabled={currentUser.role === 'usthad'}
            onChange={(e) => setActiveCollectorId(e.target.value)}
            className="bg-transparent text-emerald-300 font-bold focus:outline-none text-right text-xs"
          >
            {collectors.map((col) => (
              <option key={col.id} value={col.id} className="bg-emerald-950 text-white">
                {col.name} ({col.receiptBook})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quick Search Folio */}
      <div className="p-3 bg-white border-b border-slate-200">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search Sl #, ID, or Name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim() && filteredResidents.length > 0) {
                  e.preventDefault();
                  setSelectedResidentId(filteredResidents[0].id);
                  setSearchQuery('');
                  setSelectedMonths([]);
                }
              }}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>
          {currentResident && (
            <button
              type="button"
              onClick={() => {
                setSelectedResidentId(null);
                setSelectedMonths([]);
              }}
              className="px-2.5 py-2 bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 border border-slate-300 hover:border-red-300 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
            >
              Clear
            </button>
          )}
        </div>

        {searchQuery.trim() && (
          <div className="mt-1.5 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg">
            {filteredResidents.length > 0 ? (
              filteredResidents.map((r) => {
                const sl = getMemberSerialForYear(r, selectedYear);
                return (
                  <button
                    key={r.id}
                    onClick={() => {
                      setSelectedResidentId(r.id);
                      setSearchQuery('');
                      setSelectedMonths([]);
                    }}
                    className="w-full text-left p-2.5 border-b border-slate-100 flex items-center justify-between text-xs hover:bg-emerald-50"
                  >
                    <div>
                      <span className="font-extrabold text-emerald-900 mr-1.5 font-mono">
                        #{sl}
                      </span>
                      <span className="text-[10px] bg-slate-100 text-slate-700 px-1 py-0.2 rounded font-mono mr-1">
                        {r.permanentId}
                      </span>
                      <span className="font-bold text-slate-800 font-malayalam">
                        {r.name}
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-3 text-center text-xs text-slate-500">No members matched</div>
            )}
          </div>
        )}
      </div>

      {currentResident ? (
        <>
          {/* Selected Resident Card */}
      <div className="p-3">
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-emerald-100">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-1.5">
              <span className="bg-emerald-100 text-emerald-900 font-bold font-mono text-xs px-2 py-0.5 rounded-md">
                Sl #{currentYearSerial}
              </span>
              <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-mono font-semibold">
                {currentResident.permanentId}
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Year {selectedYear}
            </span>
          </div>

          <h3 className="text-xl font-extrabold text-slate-900 font-malayalam mt-1">
            {currentResident.name}
          </h3>
          {currentResident.englishName && (
            <p className="text-xs text-slate-500">{currentResident.englishName}</p>
          )}

          {currentResident.houseName && (
            <div className="mt-2 text-xs text-slate-600 bg-slate-50 p-2 rounded-lg">
              House: {currentResident.houseName}
            </div>
          )}

          {/* Student Status & Year Fee Structure */}
          {(() => {
            const yrStdCount = getEnrolledStudentsForYear(currentResident, selectedYear).length;
            const mobCalc = calculateMonthlyFee(
              currentResident,
              selectedYear,
              selectedMonthIdx,
              feeRules
            );
            const mobRule = getFeeRuleForYear(selectedYear, feeRules);
            return (
              <div className="mt-3 space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs">
                    <GraduationCap className="w-4 h-4 text-emerald-700" />
                    <span className="font-semibold text-slate-800">
                      {yrStdCount > 0
                        ? `${yrStdCount} Madrasa Students`
                        : currentResident.exemptMahalluFee
                        ? 'No Mahallu Fee'
                        : 'Mahallu Rate'}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded">
                    ₹{mobCalc.fee}/mo
                  </span>
                </div>
                <div className="text-[10px] text-slate-500">
                  {selectedYear} Rate: ₹{mobRule.studentFee}/std •{' '}
                  {currentResident.exemptMahalluFee
                    ? 'Student-Only (₹0 when not studying)'
                    : `Mahallu ₹${mobRule.mahalluFee}`}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Month Selection Buttons */}
      <div className="px-3">
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Select Months ({mobilePayYear}):
            </span>
            <div className="flex items-center gap-1 flex-wrap">
              {payYears.map((y) => {
                const cnt = selectedMonths.filter((i) => i.year === y).length;
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setMobilePayYear(y)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer ${
                      mobilePayYear === y
                        ? 'bg-slate-900 text-emerald-400 border-slate-900'
                        : cnt > 0
                        ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    {y}
                    {cnt > 0 ? ` (${cnt})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] text-slate-500">
              {selectedMonths.length > 0
                ? formatCrossYearMonthsSpan(selectedMonths)
                : 'Tap months across years'}
            </span>
            <div className="flex items-center gap-2">
              {selectedMonths.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedMonths([])}
                  className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const unpaids = MONTH_NAMES.map((_, i) => i)
                    .filter(
                      (i) =>
                        !currentResident.months[`${MONTH_NAMES[i]} ${mobilePayYear}`]?.paid &&
                        calculateMonthlyFee(currentResident, mobilePayYear, i, feeRules).fee > 0
                    )
                    .map((mIdx) => ({ year: mobilePayYear, monthIdx: mIdx }));
                  const otherYears = selectedMonths.filter((i) => i.year !== mobilePayYear);
                  setSelectedMonths(normalizeSortedYearMonths([...otherYears, ...unpaids]));
                }}
                className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
              >
                All Unpaid ({mobilePayYear})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {MONTH_SHORT_NAMES.map((mShort, idx) => {
              const monthKey = `${MONTH_NAMES[idx]} ${mobilePayYear}`;
              const isPaid = currentResident.months[monthKey]?.paid;
              const isSelected = selectedMonths.some(
                (i) => i.year === mobilePayYear && i.monthIdx === idx
              );
              const { fee, isExemptNoFee } = calculateMonthlyFee(
                currentResident,
                mobilePayYear,
                idx,
                feeRules
              );

              return (
                <button
                  key={mShort}
                  type="button"
                  disabled={isPaid}
                  onClick={() => toggleMonth(idx)}
                  className={`p-2.5 rounded-xl text-center text-xs font-bold transition flex flex-col items-center justify-center cursor-pointer ${
                    isPaid
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 opacity-60'
                      : isSelected
                      ? 'bg-emerald-600 text-white border-2 border-emerald-700 shadow-md ring-2 ring-emerald-300'
                      : isExemptNoFee
                      ? 'bg-slate-100 text-slate-400 border border-slate-200'
                      : 'bg-slate-50 text-slate-800 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span className="text-sm">{mShort}</span>
                  <span className="text-[10px] font-normal">
                    {isPaid ? 'PAID' : isExemptNoFee ? 'No Fee' : `₹${fee}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Floating Bottom Action Bar for Mobile */}
      <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto p-3 bg-white/95 backdrop-blur border-t border-slate-200 shadow-2xl z-30 flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] uppercase font-bold text-slate-500 block">
            Total Amount:
          </span>
          <span className="text-xl font-black text-emerald-950">
            {formatCurrency(totalAmount)}
          </span>
        </div>

        <button
          onClick={handleCollect}
          disabled={selectedMonths.length === 0}
          className={`flex-1 py-3 px-4 rounded-xl font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition cursor-pointer ${
            selectedMonths.length > 0
              ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-emerald-900/30 active:scale-95'
              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Collect & Issue Receipt</span>
        </button>
      </div>
        </>
      ) : (
        <div className="p-6 text-center">
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
            <Search className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
            <p className="font-bold text-slate-800 text-sm mb-1">
              Search Member to Collect Fees
            </p>
            <p className="text-xs text-slate-500">
              Enter a Serial Number (Sl #), Permanent ID, or Name in the search bar above.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
