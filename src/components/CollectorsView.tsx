import React from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import { MONTH_NAMES } from '../types';
import {
  formatCurrency,
  isEntryForCollector,
  splitEntriesCashAndUpi,
} from '../utils/feeCalculator';
import {
  Users,
  BookOpen,
  Settings,
  FileSpreadsheet,
  ArrowRight,
  Mail,
  Phone,
  QrCode,
  Smartphone,
} from 'lucide-react';
import { resolveCollectorUpiDetails } from '../utils/upiQr';

interface CollectorsViewProps {
  onOpenAdmin: () => void;
  onOpenStaffReportModal: (collectorName?: string) => void;
  onOpenUsthadReportModal: () => void;
  onSelectLedgerView: () => void;
  onOpenProfile?: () => void;
}

export const CollectorsView: React.FC<CollectorsViewProps> = ({
  onOpenAdmin,
  onOpenStaffReportModal,
  onOpenUsthadReportModal,
  onSelectLedgerView,
  onOpenProfile,
}) => {
  const {
    collectors,
    ledgerEntries,
    selectedYear,
    selectedMonthIdx,
    currentUser,
    switchUser,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const activeMonthName = MONTH_NAMES[selectedMonthIdx];

  const visibleCollectors = isAdmin
    ? collectors
    : collectors.filter(
        (c) =>
          c.id === currentUser.collectorId ||
          c.name.trim().toLowerCase() === currentUser.name.trim().toLowerCase()
      );

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-700" aria-hidden="true" />
            <span>{isAdmin ? 'Collectors & Assigned Receipt Desks' : 'My Collector Desk & Book'}</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {isAdmin
              ? 'View assigned receipt books, sequential sheet counters, or preview a collector desk.'
              : 'Track your receipt book counter and open your personal collection report.'}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer transition shrink-0"
          >
            <Settings className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Manage Collectors</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleCollectors.map((col) => {
          const colUser = {
            id: col.id,
            name: col.name,
            role: 'usthad' as const,
            username: col.username,
            email: col.email,
            uid: col.uid,
            assignedBook: col.receiptBook,
            collectorId: col.id,
            phone: col.phone,
            gpayPhone: col.gpayPhone ?? null,
            upiId: col.upiId ?? null,
            photoUrl: col.photoUrl ?? null,
          };
          const upiDetails = resolveCollectorUpiDetails(col);

          const colEntries = ledgerEntries.filter((e) => isEntryForCollector(e, colUser));
          const yearEntries = colEntries.filter((e) => e.year === selectedYear);
          const yearTotal = yearEntries.reduce((s, e) => s + e.amount, 0);
          const yearSplit = splitEntriesCashAndUpi(yearEntries);
          const monthTotal = colEntries
            .filter((e) => e.year === selectedYear && e.collectionMonth.startsWith(activeMonthName))
            .reduce((s, e) => s + e.amount, 0);

          return (
            <div
              key={col.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-extrabold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                    {col.photoUrl ? (
                      <img
                        src={col.photoUrl}
                        alt={col.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      col.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-sm text-slate-900 truncate">{col.name}</h4>
                    <div className="flex items-center gap-2 flex-wrap mt-1 text-[11px] text-slate-600">
                      {col.phone && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="w-3 h-3" aria-hidden="true" />
                          <span>{col.phone}</span>
                        </span>
                      )}
                      {col.email && (
                        <span className="inline-flex items-center gap-1 truncate">
                          <Mail className="w-3 h-3" aria-hidden="true" />
                          <span className="truncate">{col.email}</span>
                        </span>
                      )}
                      {(upiDetails.gpayPhone || upiDetails.upiId) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                          {upiDetails.hasValidVpa ? (
                            <QrCode className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                          ) : (
                            <Smartphone className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                          )}
                          <span className="font-mono">
                            {upiDetails.upiId || `GPay: ${upiDetails.gpayPhone}`}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold tabular-nums shrink-0">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{col.receiptBook}</span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">Next Sheet</div>
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                    #{col.currentReceiptNo}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">{activeMonthName}</div>
                  <div className="text-sm font-extrabold text-emerald-700 tabular-nums mt-0.5">
                    {formatCurrency(monthTotal)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-600">{selectedYear} Total</div>
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(yearTotal)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-3 py-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-900">{selectedYear} Cash</span>
                  <span className="font-extrabold text-emerald-800 tabular-nums">
                    {formatCurrency(yearSplit.cashTotal)}
                  </span>
                </div>
                <div className="bg-teal-50/70 border border-teal-200 rounded-xl px-3 py-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-teal-900">{selectedYear} UPI</span>
                  <span className="font-extrabold text-teal-800 tabular-nums">
                    {formatCurrency(yearSplit.upiTotal)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 flex-wrap">
                {isAdmin ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenStaffReportModal(col.name)}
                      className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>SCR Sheet</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        switchUser(colUser);
                        onSelectLedgerView();
                      }}
                      className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer transition"
                    >
                      <span>Preview Desk</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <div className="flex items-center justify-end gap-2 w-full sm:w-auto flex-wrap">
                    {onOpenProfile && (
                      <button
                        type="button"
                        onClick={onOpenProfile}
                        className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-bold cursor-pointer transition"
                      >
                        <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {upiDetails.gpayPhone || upiDetails.upiId
                            ? 'Edit GPay / UPI'
                            : 'Add GPay Number'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenUsthadReportModal}
                      className="flex-1 sm:flex-initial min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl sm:rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer transition"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>My Collection Report</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
