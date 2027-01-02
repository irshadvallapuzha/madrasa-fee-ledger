import React, { Suspense, useMemo, useState } from 'react';
import { useMadrasa } from '../context/MadrasaContext';
import {
  getLocalDateString,
  getReconciledLedgerEntries,
  resolveFullReceiptForMonthPayment,
} from '../utils/feeCalculator';
import { Sidebar, AppWorkspaceView } from './Sidebar';
import { Header } from './Header';
import { MobileBottomNav } from './MobileBottomNav';
import { KpiScorecards } from './KpiScorecards';
import { CollectionDesk } from './CollectionDesk';
import { LedgerTable } from './LedgerTable';
import { StaffReportView } from './StaffReportView';
import { CollectorsView } from './CollectorsView';
import { ErrorBoundary } from './ErrorBoundary';
import type { ReceiptData } from './modals/ReceiptModal';
import { Resident } from '../types';
import {
  ShieldCheck,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Upload,
  X,
  Zap,
} from 'lucide-react';

// Code-split heavy modal dialogs and PDF libraries so initial dashboard loads faster
const DirectPayModal = React.lazy(() =>
  import('./modals/DirectPayModal').then((m) => ({ default: m.DirectPayModal }))
);
const AddResidentModal = React.lazy(() =>
  import('./modals/AddResidentModal').then((m) => ({ default: m.AddResidentModal }))
);
const EditResidentModal = React.lazy(() =>
  import('./modals/EditResidentModal').then((m) => ({ default: m.EditResidentModal }))
);
const StaffReportModal = React.lazy(() =>
  import('./modals/StaffReportModal').then((m) => ({ default: m.StaffReportModal }))
);
const UsthadReportModal = React.lazy(() =>
  import('./modals/UsthadReportModal').then((m) => ({ default: m.UsthadReportModal }))
);
const AdminModal = React.lazy(() =>
  import('./modals/AdminModal').then((m) => ({ default: m.AdminModal }))
);
const LoginModal = React.lazy(() =>
  import('./modals/LoginModal').then((m) => ({ default: m.LoginModal }))
);
const ProfileModal = React.lazy(() =>
  import('./modals/ProfileModal').then((m) => ({ default: m.ProfileModal }))
);
const NewYearWizardModal = React.lazy(() =>
  import('./modals/NewYearWizardModal').then((m) => ({ default: m.NewYearWizardModal }))
);
const StudentPromotionModal = React.lazy(() =>
  import('./modals/StudentPromotionModal').then((m) => ({ default: m.StudentPromotionModal }))
);
const BulkMemberImportModal = React.lazy(() =>
  import('./modals/BulkMemberImportModal').then((m) => ({ default: m.BulkMemberImportModal }))
);
const ReceiptModal = React.lazy(() =>
  import('./modals/ReceiptModal').then((m) => ({ default: m.ReceiptModal }))
);
const DatePaymentsModal = React.lazy(() =>
  import('./modals/DatePaymentsModal').then((m) => ({ default: m.DatePaymentsModal }))
);
const MemberDuesLookupModal = React.lazy(() =>
  import('./modals/MemberDuesLookupModal').then((m) => ({ default: m.MemberDuesLookupModal }))
);

const AuthenticatedApp: React.FC = () => {
  const {
    selectedYear,
    feeRules,
    isCloudAdmin,
    currentUser,
    institutionProfile,
    residents,
    ledgerEntries,
    selectedResidentId,
    setSelectedResidentId,
    getMemberSerialForYear,
    cloudError,
    dismissCloudError,
    localBackupCount,
    uploadLocalBackupToCloud,
  } = useMadrasa();

  const isAdmin = currentUser.role === 'admin';
  const [activeView, setActiveView] = useState<AppWorkspaceView>('ledger');
  const [tierFilter, setTierFilter] = useState<'ALL' | 'STUDENT' | 'MAHALLU'>('ALL');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [isDateLookupOpen, setIsDateLookupOpen] = useState(false);
  const [dateLookupValue, setDateLookupValue] = useState(() => getLocalDateString());
  const [isDuesLookupOpen, setIsDuesLookupOpen] = useState(false);
  const [duesLookupResidentId, setDuesLookupResidentId] = useState<string | null>(null);

  const [isDirectPayOpen, setIsDirectPayOpen] = useState(false);
  const [preSelectedResident, setPreSelectedResident] = useState<Resident | null>(null);

  const [isAddResidentOpen, setIsAddResidentOpen] = useState(false);
  const [isEditResidentOpen, setIsEditResidentOpen] = useState(false);
  const [editResidentId, setEditResidentId] = useState<string | null>(null);

  const [isStaffReportOpen, setIsStaffReportOpen] = useState(false);
  const [staffReportCollector, setStaffReportCollector] = useState<string>('ALL');
  const [isUsthadReportOpen, setIsUsthadReportOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isNewYearWizardOpen, setIsNewYearWizardOpen] = useState(false);
  const [isStudentPromotionOpen, setIsStudentPromotionOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);

  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [paymentToast, setPaymentToast] = useState<string | null>(null);
  const [migratingLocal, setMigratingLocal] = useState(false);
  const [migrationBannerDismissed, setMigrationBannerDismissed] = useState(false);
  const [migrationMsg, setMigrationMsg] = useState<string | null>(null);

  const handleOpenDirectPay = (resident?: Resident) => {
    setPreSelectedResident(resident || null);
    setIsDirectPayOpen(true);
  };

  const handleOpenEditResident = (residentId: string) => {
    setEditResidentId(residentId);
    setIsEditResidentOpen(true);
  };

  const handleShowReceipt = (data: ReceiptData) => {
    setReceiptData(data);
    if (data.justRecorded) {
      const refText = data.refNo ? ` · Ref: ${data.refNo}` : '';
      const modeText = data.paymentMode ? ` (${data.paymentMode}${refText})` : refText;
      setPaymentToast(
        `Payment Recorded Successfully! ₹${data.amount.toLocaleString('en-IN')} · Receipt #${data.receiptNo}${modeText}`
      );
    }
  };

  React.useEffect(() => {
    if (!paymentToast) return;
    const t = setTimeout(() => setPaymentToast(null), 7000);
    return () => clearTimeout(t);
  }, [paymentToast]);

  const reconciledEntries = useMemo(
    () => getReconciledLedgerEntries(ledgerEntries, residents, getMemberSerialForYear),
    [ledgerEntries, residents, getMemberSerialForYear]
  );

  const handleOpenReceiptFromTable = (
    paymentDetails: any,
    resident: Resident,
    monthName: string
  ) => {
    const resolved = resolveFullReceiptForMonthPayment({
      resident,
      paymentDetails,
      reconciledEntries,
      fallbackMonthSpan: monthName.includes('20') ? monthName : `${monthName} ${selectedYear}`,
      fallbackAmount: Number(paymentDetails?.amount) || 0,
    });
    setReceiptData({
      receiptNo: resolved.receiptNo,
      receiptBook: resolved.receiptBook,
      collector: resolved.collector,
      residentName: resident.name,
      folio: `${selectedYear}/#${getMemberSerialForYear(resident, selectedYear)} (${resident.permanentId})`,
      monthsSpan: resolved.monthsSpan,
      amount: resolved.amount,
      date: resolved.date,
      paymentMode: resolved.paymentMode,
      refNo: resolved.refNo,
      residentId: resident.id,
      residentPhone: resident.phone,
      permanentId: resident.permanentId,
    });
  };

  const handleSelectWorkspaceView = (view: AppWorkspaceView) => {
    setSelectedResidentId(null);
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 flex">
      {/* Left Fixed Emerald Sidebar (Desktop) & Slide-Over Drawer (Mobile) */}
      <Sidebar
        activeView={activeView}
        hasSelectedResident={Boolean(selectedResidentId)}
        onSelectView={handleSelectWorkspaceView}
        onOpenAdmin={() => setIsAdminOpen(true)}
        onOpenLogin={() => setIsLoginOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
        onOpenAddResident={() => setIsAddResidentOpen(true)}
        onOpenUsthadReport={() => setIsUsthadReportOpen(true)}
        onOpenDuesLookup={() => {
          setDuesLookupResidentId(selectedResidentId || null);
          setIsDuesLookupOpen(true);
        }}
        onExportCSV={() => {
          import('../utils/exportUtils').then(({ exportYearRegisterToCSV }) => {
            exportYearRegisterToCSV({
              residents,
              year: selectedYear,
              feeRules,
              getMemberSerialForYear,
            });
          });
        }}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-[240px] flex flex-col min-w-0 min-h-screen">
        <Header
          activeView={activeView}
          tierFilter={tierFilter}
          onChangeTierFilter={(tier) => {
            setTierFilter(tier);
            if (selectedResidentId) {
              setSelectedResidentId(null);
            }
          }}
          onBackToLedger={() => setSelectedResidentId(null)}
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
          onOpenDirectPay={() => handleOpenDirectPay()}
          onOpenAddResident={() => setIsAddResidentOpen(true)}
          onOpenProfile={() => setIsProfileOpen(true)}
          onOpenDateLookup={() => setIsDateLookupOpen(true)}
          onOpenReceipt={handleShowReceipt}
        />

        <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-28 lg:py-6">
          {cloudError && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
                <span>Cloud Sync Alert: {cloudError}</span>
              </div>
              <button
                type="button"
                onClick={dismissCloudError}
                aria-label="Dismiss alert"
                className="p-1 text-rose-700 hover:text-rose-950 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {migrationMsg && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span>{migrationMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setMigrationMsg(null)}
                aria-label="Dismiss notice"
                className="p-1 text-emerald-700 hover:text-emerald-950 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {isCloudAdmin && !migrationBannerDismissed && localBackupCount > residents.length && (
            <div className="mb-4 p-4 bg-white border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs">
              <div className="flex items-start gap-2.5">
                <Cloud className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-bold text-slate-900 text-sm">
                    Found {localBackupCount} Members Saved on This Browser
                  </div>
                  <p className="text-slate-600">
                    Cloud currently has {residents.length} members. Upload your saved local register so all devices see all {localBackupCount} families live.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={migratingLocal}
                  onClick={async () => {
                    setMigratingLocal(true);
                    const res = await uploadLocalBackupToCloud();
                    setMigratingLocal(false);
                    setMigrationMsg(res.message);
                    if (res.success) setMigrationBannerDismissed(true);
                  }}
                  className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  {migratingLocal ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Upload {localBackupCount} Members to Cloud</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMigrationBannerDismissed(true)}
                  aria-label="Dismiss local backup banner"
                  className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                  title="Dismiss (you can still upload from Admin → Backup)"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Primary Active Workspace View */}
          {selectedResidentId ? (
            <CollectionDesk
              onShowReceipt={handleShowReceipt}
              onOpenEditResident={handleOpenEditResident}
              onOpenProfile={() => setIsProfileOpen(true)}
              onOpenDuesLookup={(resId) => {
                setDuesLookupResidentId(resId);
                setIsDuesLookupOpen(true);
              }}
            />
          ) : activeView === 'staff_report' && isAdmin ? (
            <StaffReportView
              onOpenStaffReportModal={(colName) => {
                setStaffReportCollector(colName || 'ALL');
                setIsStaffReportOpen(true);
              }}
              onOpenReceipt={handleShowReceipt}
            />
          ) : activeView === 'collectors' ? (
            <CollectorsView
              onOpenAdmin={() => setIsAdminOpen(true)}
              onOpenStaffReportModal={(colName) => {
                setStaffReportCollector(colName || 'ALL');
                setIsStaffReportOpen(true);
              }}
              onOpenUsthadReportModal={() => setIsUsthadReportOpen(true)}
              onSelectLedgerView={() => handleSelectWorkspaceView('ledger')}
              onOpenProfile={() => setIsProfileOpen(true)}
            />
          ) : activeView === 'matrix' ? (
            <LedgerTable
              mode="matrix"
              tierFilter={tierFilter}
              onChangeTierFilter={setTierFilter}
              onQuickPay={(res) => handleOpenDirectPay(res)}
              onEditResident={handleOpenEditResident}
              onOpenReceipt={handleOpenReceiptFromTable}
              onOpenDuesLookup={() => {
                setDuesLookupResidentId(null);
                setIsDuesLookupOpen(true);
              }}
            />
          ) : (
            <>
              <KpiScorecards />
              <LedgerTable
                mode="ledger"
                tierFilter={tierFilter}
                onChangeTierFilter={setTierFilter}
                onQuickPay={(res) => handleOpenDirectPay(res)}
                onEditResident={handleOpenEditResident}
                onOpenReceipt={handleOpenReceiptFromTable}
                onOpenDuesLookup={() => {
                  setDuesLookupResidentId(null);
                  setIsDuesLookupOpen(true);
                }}
              />
            </>
          )}
        </main>

        <footer className="bg-white border-t border-slate-200 py-4 pb-24 lg:pb-4 text-xs print:hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-slate-600">
            <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
              <span className="font-bold text-slate-900 uppercase">
                {institutionProfile.institutionName} · Reg: {institutionProfile.regNo}
              </span>
              {(institutionProfile.address || institutionProfile.place) && (
                <span>· {institutionProfile.address || institutionProfile.place}</span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
              <span>Permanent Family IDs (PF-XXX) Enabled</span>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Floating Action Button (Direct Pay Desk) */}
      {!selectedResidentId && (
        <button
          type="button"
          onClick={() => handleOpenDirectPay()}
          aria-label="Open Direct Pay Desk"
          className="lg:hidden fixed bottom-20 right-4 z-30 min-h-[46px] px-4 py-2.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-lg ring-2 ring-white inline-flex items-center gap-1.5 cursor-pointer transition active:scale-95 print:hidden"
        >
          <Zap className="w-4 h-4 fill-emerald-200 text-emerald-200" aria-hidden="true" />
          <span>Pay</span>
        </button>
      )}

      {/* Mobile Sticky Bottom Navigation Bar */}
      <MobileBottomNav
        activeView={activeView}
        hasSelectedResident={Boolean(selectedResidentId)}
        onSelectView={handleSelectWorkspaceView}
        onOpenUsthadReport={() => setIsUsthadReportOpen(true)}
        onOpenMore={() => setIsMobileSidebarOpen(true)}
      />

      <ErrorBoundary
        variant="modal"
        onReset={() => {
          setIsDirectPayOpen(false);
          setPreSelectedResident(null);
          setIsAddResidentOpen(false);
          setIsEditResidentOpen(false);
          setEditResidentId(null);
          setIsStaffReportOpen(false);
          setIsUsthadReportOpen(false);
          setIsAdminOpen(false);
          setIsLoginOpen(false);
          setIsProfileOpen(false);
          setIsNewYearWizardOpen(false);
          setIsStudentPromotionOpen(false);
          setIsBulkImportOpen(false);
          setIsDateLookupOpen(false);
          setIsDuesLookupOpen(false);
          setDuesLookupResidentId(null);
          setReceiptData(null);
        }}
      >
        <Suspense fallback={null}>
          {isUsthadReportOpen && (
            <UsthadReportModal
              isOpen={isUsthadReportOpen}
              onClose={() => setIsUsthadReportOpen(false)}
            />
          )}

          {isDirectPayOpen && (
            <DirectPayModal
              isOpen={isDirectPayOpen}
              onClose={() => {
                setIsDirectPayOpen(false);
                setPreSelectedResident(null);
              }}
              preSelectedResident={preSelectedResident}
              onShowReceipt={handleShowReceipt}
            />
          )}

          {isAddResidentOpen && (
            <AddResidentModal
              isOpen={isAddResidentOpen}
              onClose={() => setIsAddResidentOpen(false)}
            />
          )}

          {isEditResidentOpen && (
            <EditResidentModal
              isOpen={isEditResidentOpen}
              residentId={editResidentId}
              onClose={() => {
                setIsEditResidentOpen(false);
                setEditResidentId(null);
              }}
            />
          )}

          {isStaffReportOpen && (
            <StaffReportModal
              isOpen={isStaffReportOpen}
              initialCollector={staffReportCollector}
              onClose={() => {
                setIsStaffReportOpen(false);
                setStaffReportCollector('ALL');
              }}
            />
          )}

          {isAdminOpen && (
            <AdminModal
              isOpen={isAdminOpen}
              onClose={() => setIsAdminOpen(false)}
              onOpenNewYearWizard={() => setIsNewYearWizardOpen(true)}
              onOpenStudentPromotion={() => setIsStudentPromotionOpen(true)}
              onExportCSV={() => {
                import('../utils/exportUtils').then(({ exportYearRegisterToCSV }) => {
                  exportYearRegisterToCSV({
                    residents,
                    year: selectedYear,
                    feeRules,
                    getMemberSerialForYear,
                  });
                });
              }}
              onOpenBulkImport={() => setIsBulkImportOpen(true)}
            />
          )}

          {isNewYearWizardOpen && (
            <NewYearWizardModal
              isOpen={isNewYearWizardOpen}
              onClose={() => setIsNewYearWizardOpen(false)}
            />
          )}

          {isLoginOpen && (
            <LoginModal
              isOpen={isLoginOpen}
              onClose={() => setIsLoginOpen(false)}
            />
          )}

          {isProfileOpen && (
            <ProfileModal
              isOpen={isProfileOpen}
              onClose={() => setIsProfileOpen(false)}
            />
          )}

          {isStudentPromotionOpen && (
            <StudentPromotionModal
              isOpen={isStudentPromotionOpen}
              onClose={() => setIsStudentPromotionOpen(false)}
            />
          )}

          {isBulkImportOpen && (
            <BulkMemberImportModal
              isOpen={isBulkImportOpen}
              onClose={() => setIsBulkImportOpen(false)}
            />
          )}

          {receiptData && (
            <ReceiptModal
              isOpen={!!receiptData}
              data={receiptData}
              onClose={() => setReceiptData(null)}
            />
          )}

          {paymentToast && (
            <div
              role="status"
              aria-live="polite"
              className="fixed top-4 right-4 left-4 sm:left-auto sm:max-w-md z-[70] bg-emerald-900 text-white border border-emerald-500/60 shadow-2xl rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between gap-3 animate-fadeIn print:hidden"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" aria-hidden="true" />
                <span className="leading-snug">{paymentToast}</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss payment success notification"
                onClick={() => setPaymentToast(null)}
                className="p-1 text-emerald-200 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {isDateLookupOpen && (
            <DatePaymentsModal
              isOpen={isDateLookupOpen}
              onClose={() => setIsDateLookupOpen(false)}
              selectedDate={dateLookupValue}
              onDateChange={(nextDate) =>
                setDateLookupValue(nextDate || getLocalDateString())
              }
            />
          )}

          {isDuesLookupOpen && (
            <MemberDuesLookupModal
              isOpen={isDuesLookupOpen}
              onClose={() => {
                setIsDuesLookupOpen(false);
                setDuesLookupResidentId(null);
              }}
              initialResidentId={duesLookupResidentId}
            />
          )}
        </Suspense>
      </ErrorBoundary>
    </div>
  );
};

export default AuthenticatedApp;
