import React, { useState, useMemo } from 'react';
import { useMadrasa } from '../../context/MadrasaContext';
import {
  calculateMonthlyFee,
  calculateYearlySummary,
  calculateAllYearsBalance,
  getEnrolledStudentsForYear,
  formatCurrency,
} from '../../utils/feeCalculator';
import {
  X,
  Search,
  Share2,
  Calendar,
  CreditCard,
  Building2,
  QrCode,
} from 'lucide-react';
import { UpiQrCard } from '../UpiQrCard';
import { resolveCollectorUpiDetails } from '../../utils/upiQr';

interface MemberDuesLookupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPayForMember: (resident: any) => void;
}

export const MemberDuesLookupModal: React.FC<MemberDuesLookupModalProps> = ({
  isOpen,
  onClose,
  onPayForMember,
}) => {
  const { residents, collectors, currentUser, years, selectedYear, feeRules, getMemberSerialForYear } =
    useMadrasa();

  const [searchNumber, setSearchNumber] = useState('');
  const [inquiryYear, setInquiryYear] = useState<number>(selectedYear);
  const [showQr, setShowQr] = useState(false);
  const [qrScope, setQrScope] = useState<'year' | 'all'>('year');
  const [qrCollectorId, setQrCollectorId] = useState<string>('');

  const defaultQrCollector = useMemo(() => {
    if (currentUser.role === 'usthad' && currentUser.collectorId) {
      const own = collectors.find((c) => c.id === currentUser.collectorId);
      if (own) return own;
    }
    return (
      collectors.find((c) => {
        const d = resolveCollectorUpiDetails(c);
        return d.hasValidVpa || Boolean(d.gpayPhone);
      }) || collectors[0]
    );
  }, [collectors, currentUser]);

  const activeQrCollector = useMemo(
    () => collectors.find((c) => c.id === qrCollectorId) || defaultQrCollector,
    [collectors, qrCollectorId, defaultQrCollector]
  );

  const matchedResident = useMemo(() => {
    if (!searchNumber.trim()) return null;
    const q = searchNumber.trim().toLowerCase();

    return residents.find((r) => {
      const sl = getMemberSerialForYear(r, inquiryYear).toString();
      const defaultSl = r.serialNumber.toString();
      const pid = r.permanentId.toLowerCase();

      return sl === q || defaultSl === q || pid === q || pid === `pf-${q.padStart(3, '0')}`;
    });
  }, [residents, searchNumber, inquiryYear, getMemberSerialForYear]);

  const summary = useMemo(() => {
    if (!matchedResident) return null;
    return calculateYearlySummary(matchedResident, inquiryYear, feeRules);
  }, [matchedResident, inquiryYear, feeRules]);

  const allYears = useMemo(() => {
    if (!matchedResident) return null;
    return calculateAllYearsBalance(matchedResident, years, feeRules);
  }, [matchedResident, years, feeRules]);

  if (!isOpen) return null;

  const handleWhatsApp = () => {
    if (!matchedResident || !summary || !allYears) return;

    const currentSl = getMemberSerialForYear(matchedResident, inquiryYear);
    const yearStudents = getEnrolledStudentsForYear(matchedResident, inquiryYear);
    const unpaidMonths = summary.months
      .filter((m) => !m.paid)
      .map((m) => m.monthName)
      .join(', ');

    const text = encodeURIComponent(
      `*IRSHADUSWIBYAN MADRASA THEKKUMURI-3774*\n` +
      `*FEE DUES STATEMENT (${inquiryYear})*\n\n` +
      `Member: *${matchedResident.name}*\n` +
      `Register Sl: #${currentSl} (ID: ${matchedResident.permanentId})\n` +
      (yearStudents.length > 0
        ? `Students: ${yearStudents.map((s) => `${s.name} (${s.class})`).join(', ')}\n`
        : `Category: Mahallu Fee\n`) +
      `---------------------------------\n` +
      `Total ${inquiryYear} Due: *₹${summary.totalDue}*\n` +
      `Total All-Years Due: *₹${allYears.totalAllYearsPending}*\n` +
      (unpaidMonths ? `Unpaid Months: ${unpaidMonths}\n` : `Status: All dues cleared!\n`) +
      `---------------------------------\n` +
      `_Please clear pending fees at the Madrasa office or with assigned Usthad._`
    );

    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-fadeIn text-xs flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-950 text-white p-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-600 text-white font-bold">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">Check Member Dues by Number</h3>
              <p className="text-[11px] text-emerald-200">
                Instant balance breakdown by Register Sl # or Permanent ID
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-emerald-300 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Search Inputs */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                autoFocus
                placeholder="Enter Serial # or Permanent ID (e.g. 57 or PF-057)..."
                value={searchNumber}
                onChange={(e) => setSearchNumber(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold font-mono text-emerald-950 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
            <select
              aria-label="Select inquiry year"
              value={inquiryYear}
              onChange={(e) => setInquiryYear(Number(e.target.value))}
              className="bg-slate-100 border border-slate-300 rounded-xl px-2.5 py-2 font-bold font-mono text-xs"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          {/* Result Card */}
          {matchedResident && summary && allYears ? (
            <div className="bg-slate-50 border border-emerald-200 rounded-2xl p-4 space-y-3 animate-fadeIn">
              <div className="flex items-start justify-between border-b border-slate-200 pb-2.5">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="font-mono font-bold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded text-xs">
                      Sl #{getMemberSerialForYear(matchedResident, inquiryYear)}
                    </span>
                    <span className="font-mono text-[10px] bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded font-bold">
                      {matchedResident.permanentId}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 font-malayalam">
                    {matchedResident.name}
                  </h3>
                  {matchedResident.houseName && (
                    <p className="text-[11px] text-slate-500">{matchedResident.houseName}</p>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-[11px] font-bold text-emerald-800 block">
                    {getEnrolledStudentsForYear(matchedResident, inquiryYear).length > 0
                      ? `${getEnrolledStudentsForYear(matchedResident, inquiryYear).length} Students`
                      : 'Mahallu Rate'}
                  </span>
                </div>
              </div>

              {/* Dues Cards */}
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-rose-800 block">
                    Year {inquiryYear} Due
                  </span>
                  <span className="text-lg font-black text-rose-950">
                    {formatCurrency(summary.totalDue)}
                  </span>
                </div>
                <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl">
                  <span className="text-[10px] uppercase font-bold text-red-800 block">
                    Total All-Years Due
                  </span>
                  <span className="text-lg font-black text-red-950">
                    {formatCurrency(allYears.totalAllYearsPending)}
                  </span>
                </div>
              </div>

              {/* Month Status Mini-Grid */}
              <div>
                <span className="font-bold text-slate-700 block mb-1 text-[11px]">
                  {inquiryYear} Month-by-Month Status:
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {summary.months.map((m) => (
                    <div
                      key={m.monthKey}
                      className={`p-1 rounded text-center text-[10px] font-bold border ${
                        m.paid
                          ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          : 'bg-rose-50 text-rose-900 border-rose-200'
                      }`}
                    >
                      <div>{m.monthName.slice(0, 3)}</div>
                      <div className="font-normal opacity-90">
                        {m.paid ? 'PAID' : `₹${m.expectedFee}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={handleWhatsApp}
                  className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>WhatsApp Slip</span>
                </button>
                {(summary.totalDue > 0 || allYears.totalAllYearsPending > 0) && activeQrCollector && (
                  <button
                    type="button"
                    onClick={() => setShowQr((prev) => !prev)}
                    className={`flex-1 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer border ${
                      showQr
                        ? 'bg-emerald-100 text-emerald-950 border-emerald-400'
                        : 'bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-300'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{showQr ? 'Hide GPay QR' : 'GPay / UPI QR'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPayForMember(matchedResident);
                  }}
                  className="flex-1 py-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-emerald-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Collect Dues</span>
                </button>
              </div>

              {showQr && activeQrCollector && (summary.totalDue > 0 || allYears.totalAllYearsPending > 0) && (
                <div className="space-y-2 pt-1">
                  {summary.totalDue > 0 && allYears.totalAllYearsPending > summary.totalDue && (
                    <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setQrScope('year')}
                        className={`py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          qrScope === 'year'
                            ? 'bg-white text-emerald-800 shadow-2xs border border-slate-200'
                            : 'text-slate-600'
                        }`}
                      >
                        {inquiryYear} Due ({formatCurrency(summary.totalDue)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrScope('all')}
                        className={`py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          qrScope === 'all'
                            ? 'bg-white text-emerald-800 shadow-2xs border border-slate-200'
                            : 'text-slate-600'
                        }`}
                      >
                        All-Years Due ({formatCurrency(allYears.totalAllYearsPending)})
                      </button>
                    </div>
                  )}
                  <UpiQrCard
                    collector={activeQrCollector}
                    allCollectors={currentUser.role === 'admin' ? collectors : undefined}
                    onChangeCollectorId={currentUser.role === 'admin' ? setQrCollectorId : undefined}
                    amount={
                      qrScope === 'all' || summary.totalDue <= 0
                        ? allYears.totalAllYearsPending
                        : summary.totalDue
                    }
                    note={`Sl ${getMemberSerialForYear(matchedResident, inquiryYear)} Dues ${inquiryYear}`}
                    compact
                  />
                </div>
              )}
            </div>
          ) : searchNumber.trim() ? (
            <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-2xl text-center text-slate-500">
              No member found with number <strong>"{searchNumber}"</strong> in year {inquiryYear}.
            </div>
          ) : (
            <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-2xl text-center text-slate-400">
              Enter any member's Sl Number or Permanent ID to view their fee statement.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
